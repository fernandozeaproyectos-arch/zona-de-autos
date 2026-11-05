// Internal adapter contract. No browser endpoint may manufacture receipts or run a model.
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { operationsContext } from "./guard.server.ts";
import { inWindow } from "./policy.ts";
const micros = z.number().int().min(0).max(1e12);
export async function reserveAiBudget(db: Pool, input: unknown) {
  const data = z
    .object({
      requestKey: z.string().min(1).max(200),
      articleId: z.string().uuid().nullable(),
      estimatedMicros: micros,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const ctx = await operationsContext(c, true);
    for (const expired of (
      await c.query(
        "UPDATE editorial_budget_reservations SET state='released' WHERE state='reserved' AND expires_at<=now() RETURNING id",
      )
    ).rows)
      await c.query(
        "INSERT INTO editorial_budget_events(reservation_id,kind,details) VALUES($1,'released','{\"reason\":\"expired\"}')",
        [expired.id],
      );
    const old = (
      await c.query("SELECT * FROM editorial_budget_reservations WHERE request_key=$1", [
        data.requestKey,
      ])
    ).rows[0];
    if (old) {
      if (
        old.article_id !== data.articleId ||
        Number(old.estimated_micros) !== data.estimatedMicros
      )
        throw new CmsError(409, "IDEMPOTENCY_CONFLICT", "La clave ya corresponde a otra reserva.");
      if (
        old.state === "reserved" &&
        (ctx.paused || !inWindow(new Date(), ctx.settings) || ctx.settings.dailyBudgetMicros === 0)
      )
        throw new CmsError(
          409,
          "BUDGET_BLOCKED",
          "La reserva no habilita trabajo durante una pausa o fuera del horario/presupuesto.",
        );
      return { id: old.id, state: old.state, expiresAt: old.expires_at };
    }
    const total = Number(
      (
        await c.query(
          "SELECT (SELECT coalesce(sum(cost_micros),0) FROM editorial_ai_usage WHERE (occurred_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date)+(SELECT coalesce(sum(estimated_micros),0) FROM editorial_budget_reservations WHERE state='reserved') AS n",
          [ctx.settings.timezone],
        )
      ).rows[0].n,
    );
    if (
      ctx.paused ||
      !inWindow(new Date(), ctx.settings) ||
      ctx.settings.dailyBudgetMicros === 0 ||
      total + data.estimatedMicros > ctx.settings.dailyBudgetMicros
    )
      throw new CmsError(
        409,
        "BUDGET_BLOCKED",
        "Pausa, horario o presupuesto impiden reservar trabajo IA.",
      );
    const row = (
      await c.query(
        "INSERT INTO editorial_budget_reservations(request_key,article_id,estimated_micros,state,expires_at) VALUES($1,$2,$3,'reserved',now()+interval '15 minutes') RETURNING id,state,expires_at",
        [data.requestKey, data.articleId, data.estimatedMicros],
      )
    ).rows[0];
    await c.query(
      "INSERT INTO editorial_budget_events(reservation_id,kind,details) VALUES($1,'reserved',$2)",
      [
        row.id,
        JSON.stringify({ estimatedMicros: data.estimatedMicros, settingsId: ctx.settingsId }),
      ],
    );
    return { id: row.id, state: row.state, expiresAt: row.expires_at };
  });
}
export async function releaseAiBudget(db: Pool, reservationId: string) {
  z.string().uuid().parse(reservationId);
  return transaction(db, async (c) => {
    await operationsContext(c, true);
    const result = await c.query(
      "UPDATE editorial_budget_reservations SET state='released' WHERE id=$1 AND state='reserved' RETURNING id",
      [reservationId],
    );
    if (result.rowCount)
      await c.query(
        "INSERT INTO editorial_budget_events(reservation_id,kind,details) VALUES($1,'released','{\"reason\":\"adapter_cancelled\"}')",
        [reservationId],
      );
  });
}
export async function recordAiReceipt(db: Pool, input: unknown) {
  const data = z
    .object({
      reservationId: z.string().uuid(),
      receiptKey: z.string().min(1).max(200),
      provider: z.string().min(1).max(80),
      model: z.string().min(1).max(120),
      inputTokens: z.number().int().min(0).max(1e8),
      outputTokens: z.number().int().min(0).max(1e8),
      costMicros: micros,
      latencyMs: z.number().int().min(0).max(2147483647),
      occurredAt: z.string().datetime(),
    })
    .strict()
    .parse(input);
  if (Date.parse(data.occurredAt) > Date.now() + 60000)
    throw new CmsError(400, "VALIDATION", "El recibo no puede tener una fecha futura.");
  const digest = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  return transaction(db, async (c) => {
    await operationsContext(c, true);
    const old = (
      await c.query(
        "SELECT id,receipt_hash FROM editorial_ai_usage WHERE reservation_id=$1 OR receipt_key=$2",
        [data.reservationId, data.receiptKey],
      )
    ).rows;
    if (old.length) {
      if (old.length !== 1 || old[0].receipt_hash !== digest)
        throw new CmsError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "Recibo incompatible con el ya registrado.",
        );
      return old[0].id;
    }
    if (
      !(
        await c.query("SELECT id FROM editorial_budget_reservations WHERE id=$1 FOR UPDATE", [
          data.reservationId,
        ])
      ).rowCount
    )
      throw new CmsError(404, "NOT_FOUND", "Reserva no encontrada.");
    // Record the actual bill, including late/over-budget receipts. Never hide actual consumption.
    const id = (
      await c.query(
        "INSERT INTO editorial_ai_usage(reservation_id,receipt_key,provider,model,input_tokens,output_tokens,cost_micros,latency_ms,occurred_at,receipt_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",
        [
          data.reservationId,
          data.receiptKey,
          data.provider,
          data.model,
          data.inputTokens,
          data.outputTokens,
          data.costMicros,
          data.latencyMs,
          data.occurredAt,
          digest,
        ],
      )
    ).rows[0].id;
    await c.query("UPDATE editorial_budget_reservations SET state='settled' WHERE id=$1", [
      data.reservationId,
    ]);
    await c.query(
      "INSERT INTO editorial_budget_events(reservation_id,kind,details) VALUES($1,'settled',$2)",
      [data.reservationId, JSON.stringify({ receiptId: id, costMicros: data.costMicros })],
    );
    return id;
  });
}
