import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import { pollSchema, newsletterConsentSchema, type NewsletterProvider } from "./model.ts";
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const csrfFor = (token: string) => digest(`community-csrf:${token}`);
async function reviewer(c: PoolClient, actor: Actor, admin = false) {
  const current = await requireActiveActor(c, actor);
  if (
    admin
      ? !["superadministrador", "administrador"].includes(current.role)
      : !isReviewer(current.role)
  )
    throw new CmsError(403, "FORBIDDEN", "No tienes permiso para administrar comunidad.");
  return current;
}
export async function consume(
  db: Pool,
  hash: string,
  action: "advisor" | "vote" | "session" | "favorites",
) {
  const outcome = await transaction(db, async (c) => {
    const cfg = (await c.query("SELECT * FROM community_control WHERE singleton FOR SHARE"))
      .rows[0];
    const ops = (
      await c.query("SELECT paused FROM editorial_ops_control WHERE singleton FOR SHARE")
    ).rows[0];
    if (cfg.paused || ops?.paused) return "paused";
    const count = async (scope: string, bucket: string) =>
      (
        await c.query(
          "INSERT INTO community_rate(scope,bucket,used) VALUES($1,date_trunc($2,now()),1) ON CONFLICT(scope,bucket) DO UPDATE SET used=community_rate.used+1 RETURNING used",
          [scope, bucket],
        )
      ).rows[0].used as number;
    // Global first lock order prevents counter deadlocks across concurrent requests.
    if ((await count("global", "day")) > cfg.daily_limit) return "limited";
    if (
      (await count(`${action}:${hash}`, "minute")) >
      (action === "advisor" ? cfg.advisor_per_minute : action === "session" ? 30 : 10)
    )
      return "limited";
    return "ok";
  });
  if (outcome !== "ok")
    throw new CmsError(
      outcome === "paused" ? 503 : 429,
      outcome === "paused" ? "PAUSED" : "RATE_LIMIT",
      outcome === "paused"
        ? "La interacción está pausada temporalmente."
        : "Se alcanzó el límite de consultas. Intenta más tarde.",
    );
}
export async function visitor(db: Pool, token?: string, create = false) {
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const hash = digest(token);
    if (
      (
        await db.query(
          "SELECT 1 FROM community_sessions WHERE token_hash=$1 AND expires_at>now()",
          [hash],
        )
      ).rowCount
    )
      return { token, hash };
  }
  if (!create)
    throw new CmsError(401, "SESSION_REQUIRED", "Activa una sesión de interacción para continuar.");
  await consume(db, "new", "session");
  const fresh = randomBytes(32).toString("hex"),
    hash = digest(fresh);
  await db.query("INSERT INTO community_sessions(token_hash) VALUES($1)", [hash]);
  return { token: fresh, hash };
}
export async function listPolls(db: Pool) {
  return (
    await db.query(
      "SELECT id,question,choices,starts_at,ends_at,state FROM community_polls WHERE state='active' AND starts_at<=now() AND ends_at>now() ORDER BY starts_at DESC,id LIMIT 10",
    )
  ).rows as {
    id: string;
    question: string;
    choices: string[];
    starts_at: Date;
    ends_at: Date;
    state: string;
  }[];
}
export async function vote(db: Pool, hash: string, raw: unknown) {
  const data = z
    .object({ pollId: z.string().uuid(), choice: z.number().int().min(0).max(5) })
    .strict()
    .parse(raw);
  await consume(db, hash, "vote");
  return transaction(db, async (c) => {
    // Lock closure and vote together; do not record choices for closed polls.
    const poll = (
      await c.query(
        "SELECT choices FROM community_polls WHERE id=$1 AND state='active' AND starts_at<=now() AND ends_at>now() FOR SHARE",
        [data.pollId],
      )
    ).rows[0];
    if (!poll) throw new CmsError(409, "CLOSED", "La encuesta no está abierta.");
    if (data.choice >= poll.choices.length)
      throw new CmsError(400, "VALIDATION", "Opción no válida.");
    if (
      !(
        await c.query(
          "SELECT 1 FROM community_sessions WHERE token_hash=$1 AND expires_at>now() FOR SHARE",
          [hash],
        )
      ).rowCount
    )
      throw new CmsError(401, "SESSION_REQUIRED", "La sesión expiró.");
    const saved = await c.query(
      "INSERT INTO community_votes(poll_id,session_hash,choice) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING choice",
      [data.pollId, hash, data.choice],
    );
    const counts = (
      await c.query(
        "SELECT choice,count(*)::int AS count FROM community_votes WHERE poll_id=$1 GROUP BY choice",
        [data.pollId],
      )
    ).rows;
    return {
      state: saved.rowCount ? "recorded" : "already_recorded",
      counts: poll.choices.map((label: string, i: number) => ({
        label,
        count: counts.find((r) => r.choice === i)?.count ?? 0,
      })),
    };
  });
}
export async function communityBoard(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    const control = (await c.query("SELECT * FROM community_control WHERE singleton")).rows[0];
    const polls = (
      await c.query(
        "SELECT p.*,COALESCE(v.total,0)::int AS total FROM community_polls p LEFT JOIN (SELECT poll_id,count(*) AS total FROM community_votes GROUP BY poll_id) v ON v.poll_id=p.id ORDER BY created_at DESC LIMIT 100",
      )
    ).rows;
    const usage = (
      await c.query(
        "SELECT COALESCE(sum(used),0)::int AS requests FROM community_rate WHERE scope='global' AND bucket=date_trunc('day',now())",
      )
    ).rows[0].requests;
    return {
      control,
      polls,
      usage,
      modelCostMinor: 0,
      modelProvider: "not_configured",
      newsletter: "not_configured",
    };
  });
}
export async function createPoll(db: Pool, actor: Actor, raw: unknown) {
  const p = pollSchema.parse(raw);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    const id = (
      await c.query(
        "INSERT INTO community_polls(question,choices,starts_at,ends_at,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [p.question, JSON.stringify(p.choices), p.startsAt, p.endsAt, current.id],
      )
    ).rows[0].id as string;
    await recordCmsAudit(c, current, null, null, "community_poll_created", { pollId: id });
    return { id };
  });
}
export async function setPollState(db: Pool, actor: Actor, id: string, raw: unknown) {
  z.string().uuid().parse(id);
  const p = z
    .object({ state: z.enum(["active", "closed"]), reason: z.string().trim().min(10).max(500) })
    .strict()
    .parse(raw);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    const poll = (await c.query("SELECT * FROM community_polls WHERE id=$1 FOR UPDATE", [id]))
      .rows[0];
    if (!poll) throw new CmsError(404, "NOT_FOUND", "Encuesta no encontrada.");
    if (p.state === "active" && (poll.state !== "draft" || new Date(poll.ends_at) <= new Date()))
      throw new CmsError(
        409,
        "CLOSED",
        "Una encuesta cerrada no se reactiva; crea otra definición.",
      );
    await c.query("UPDATE community_polls SET state=$2 WHERE id=$1", [id, p.state]);
    await recordCmsAudit(c, current, null, null, `community_poll_${p.state}`, {
      pollId: id,
      reason: p.reason,
    });
  });
}
export async function configureCommunity(db: Pool, actor: Actor, raw: unknown) {
  const p = z
    .object({
      version: z.number().int(),
      paused: z.boolean(),
      dailyLimit: z.number().int().min(10).max(10000),
      advisorPerMinute: z.number().int().min(1).max(20),
      reason: z.string().trim().min(10).max(500),
    })
    .strict()
    .parse(raw);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor, true);
    if (
      !(
        await c.query(
          "UPDATE community_control SET paused=$1,daily_limit=$2,advisor_per_minute=$3,lock_version=lock_version+1 WHERE singleton AND lock_version=$4 RETURNING singleton",
          [p.paused, p.dailyLimit, p.advisorPerMinute, p.version],
        )
      ).rowCount
    )
      throw new CmsError(409, "CONFLICT", "La configuración cambió; recarga.");
    await recordCmsAudit(c, current, null, null, "community_configured", {
      paused: p.paused,
      reason: p.reason,
    });
  });
}
export async function subscribeNewsletter(raw: unknown, provider?: NewsletterProvider) {
  // No address is persisted or sent until an authorized, real provider exists.
  if (!provider?.ready)
    throw new CmsError(
      503,
      "NEWSLETTER_NOT_CONFIGURED",
      "Newsletter no disponible: aún no se ha configurado un proveedor y remitente autorizados. No se guardó ni envió tu correo.",
    );
  const p = newsletterConsentSchema.parse(raw);
  return provider.requestDoubleOptIn({
    email: p.email,
    consentVersion: p.consentVersion,
    confirmedConsent: true,
  });
}

export async function cleanupCommunity(db: Pool) {
  return transaction(db, async (c) => {
    const sessions = await c.query("DELETE FROM community_sessions WHERE expires_at<=now()");
    const counters = await c.query(
      "DELETE FROM community_rate WHERE bucket<now()-interval '7 days'",
    );
    return { expiredSessions: sessions.rowCount ?? 0, expiredCounters: counters.rowCount ?? 0 };
  });
}
