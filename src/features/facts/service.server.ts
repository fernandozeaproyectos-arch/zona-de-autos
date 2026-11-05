import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import {
  sourceSchema,
  claimSchema,
  gapsSchema,
  type SourceInput,
  type SourceView,
  type ClaimInput,
  type ClaimView,
  type FactCard,
  type Gap,
} from "./model.ts";
import { evaluateClaim, findConflicts, sensitiveTopics } from "./verification.ts";
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
interface CardRow {
  event_id: string;
  lock_version: number;
  gaps: Gap[];
  sensitive_review_hash: string | null;
  sensitive_review_reason: string | null;
}
interface ClaimRow {
  id: string;
  data: ClaimInput;
  review: ClaimView["review"];
  reviewed_hash: string | null;
  review_reason: string | null;
}
interface SourceRow {
  id: string;
  kind: "rss" | "document";
  feed_id: string | null;
  item_id: string | null;
  data: SourceInput;
  created_at: Date;
}
async function reviewer(c: PoolClient, actor: Actor) {
  const current = await requireActiveActor(c, actor);
  if (!isReviewer(current.role))
    throw new CmsError(
      403,
      "FORBIDDEN",
      "Solo el equipo revisor puede verificar fichas factuales.",
    );
  return current;
}
async function lock(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(731903831)");
}
async function context(c: PoolClient, eventId: string) {
  if (!(await c.query("SELECT id FROM editorial_events WHERE id=$1", [eventId])).rowCount)
    throw new CmsError(404, "NOT_FOUND", "Acontecimiento no encontrado.");
  return (
    await c.query(
      "SELECT m.item_id,i.canonical_url,s.feed_id,s.reported_url,s.title,s.summary,s.published_at,s.first_seen_at,s.last_seen_at,f.medium,f.kind,f.authorized,f.allow_summaries,f.summary_limit,f.state FROM editorial_event_members m JOIN rss_items i ON i.id=m.item_id JOIN rss_feed_items s ON s.item_id=m.item_id JOIN rss_feeds f ON f.id=s.feed_id WHERE m.event_id=$1 ORDER BY s.item_id,s.feed_id",
      [eventId],
    )
  ).rows;
}
const rssAvailable = (r: Record<string, unknown>) =>
  r["authorized"] === true && ["active", "paused"].includes(String(r["state"]));
function pendingSource(medium: string, url: string): SourceInput {
  return {
    medium,
    url,
    documentType: "reporting",
    rssField: "title",
    publishedAt: null,
    excerpt: "",
    authorized: false,
    permissionsNote: "",
    termsUrl: "",
    permissionExpiresAt: null,
    checkedAt: null,
    organizationGroup: "",
    independenceConfirmed: false,
    independenceNote: "",
    officialConfirmed: false,
    officialNote: "",
    allowQuotes: false,
    quoteLimit: 0,
  };
}
async function sources(
  c: PoolClient,
  eventId: string,
  rows: Awaited<ReturnType<typeof context>>,
): Promise<SourceView[]> {
  const stored = (
    await c.query<SourceRow>(
      "SELECT * FROM factual_sources WHERE event_id=$1 ORDER BY created_at,id",
      [eventId],
    )
  ).rows;
  return stored.map((s) => {
    const r =
      s.kind === "rss"
        ? rows.find((r) => r.item_id === s.item_id && r.feed_id === s.feed_id)
        : null;
    const data = { ...s.data };
    let text = s.kind === "document" ? data.excerpt : "",
      url = data.url,
      publishedAt = data.publishedAt,
      observedAt = data.checkedAt ?? s.created_at.toISOString();
    const reasons: string[] = [];
    if (s.kind === "rss") {
      if (!r || !rssAvailable(r)) {
        reasons.push("Fuente RSS retirada, revocada o fuera del acontecimiento.");
      } else {
        url = r.reported_url;
        data.url = url;
        data.medium = r.medium;
        publishedAt = r.published_at?.toISOString() ?? null;
        observedAt = r.last_seen_at.toISOString();
        if (data.rssField === "summary" && !r.allow_summaries)
          reasons.push("No hay permiso actual para el resumen.");
        else text = data.rssField === "summary" ? r.summary.slice(0, r.summary_limit) : r.title;
        if (data.officialConfirmed && r.kind !== "official")
          reasons.push("El catálogo ya no identifica un origen oficial.");
      }
    }
    if (!data.authorized) reasons.push("Evidencia pendiente de autorización humana.");
    if (!data.permissionExpiresAt || Date.parse(data.permissionExpiresAt) <= Date.now())
      reasons.push("Permiso caducado o sin caducidad documentada.");
    if (!data.checkedAt || Date.parse(data.checkedAt) > Date.now())
      reasons.push("Falta fecha válida de comprobación humana.");
    if (!text.trim()) reasons.push("No hay fragmento permitido disponible.");
    if (s.kind === "document" && reasons.length) {
      text = "";
      data.excerpt = "";
    }
    const originKey = r?.canonical_url ?? url;
    const signature = hash({
      id: s.id,
      kind: s.kind,
      data,
      text,
      url,
      originKey,
      publishedAt,
      reasons,
    });
    return {
      id: s.id,
      kind: s.kind,
      data,
      available: !reasons.length,
      reasons,
      text,
      url,
      originKey,
      publishedAt,
      observedAt,
      signature,
    };
  });
}
function approvalHash(data: ClaimInput, evidence: SourceView[]) {
  return hash({
    data,
    evidence: data.citations.map((c) => ({
      id: c.sourceId,
      signature: evidence.find((s) => s.id === c.sourceId)?.signature ?? null,
    })),
  });
}
export async function factualSnapshotForQuality(
  c: PoolClient,
  eventId: string,
): Promise<{ card: FactCard; inputHash: string } | null> {
  const row = (await c.query<CardRow>("SELECT * FROM factual_cards WHERE event_id=$1", [eventId]))
    .rows[0];
  if (!row) return null;
  const ctx = await context(c, eventId),
    evidence = await sources(c, eventId, ctx),
    raw = (
      await c.query<ClaimRow>(
        "SELECT * FROM factual_claims WHERE event_id=$1 ORDER BY created_at,id",
        [eventId],
      )
    ).rows;
  const claims: ClaimView[] = raw.map((r) => ({
    ...evaluateClaim(r.data, evidence),
    ...(r.review === "rejected" ? { confidence: "insufficient" as const } : {}),
    id: r.id,
    data: r.data,
    review: r.review,
    reviewReason: r.review_reason,
    verificationCurrent:
      r.review === "verified" && r.reviewed_hash === approvalHash(r.data, evidence),
  }));
  const conflicts = findConflicts(raw),
    risks = sensitiveTopics(
      [
        ...ctx.filter(rssAvailable).map((r) => r.title),
        ...raw.map(
          (r) => `${r.data.statement} ${r.data.subject} ${r.data.predicate} ${r.data.value}`,
        ),
        ...evidence.filter((s) => s.available).map((s) => s.text),
      ].join(" "),
    );
  const inputHash = hash({
    eventId,
    context: ctx
      .filter(rssAvailable)
      .map((r) => ({ item: r.item_id, feed: r.feed_id, title: r.title })),
    sources: evidence.map((s) => s.signature),
    claims: raw.map((r) => ({ id: r.id, data: r.data, review: r.review, hash: r.reviewed_hash })),
    gaps: row.gaps,
    risks,
  });
  const sensitiveReviewCurrent = risks.length === 0 || row.sensitive_review_hash === inputHash;
  const eligible = claims.filter(
    (r) =>
      r.review === "verified" &&
      r.verificationCurrent &&
      !r.issues.length &&
      ["primary_reviewed", "corroborated"].includes(r.confidence),
  );
  const reasons: string[] = [];
  if (ctx.filter(rssAvailable).length > 100)
    reasons.push(
      "Más de 100 evidencias candidatas; cobertura parcial. Acota el acontecimiento antes de redactar.",
    );
  if (
    ctx
      .filter(rssAvailable)
      .some(
        (r) =>
          !evidence.some(
            (s) =>
              s.kind === "rss" && s.originKey === r.canonical_url && s.data.medium === r.medium,
          ),
      )
  )
    reasons.push("Hay fuentes nuevas sin incorporar a la ficha; actualízala antes de redactar.");
  if (!ctx.some(rssAvailable))
    reasons.push("El acontecimiento no tiene fuentes RSS autorizadas vigentes.");
  if (!eligible.some((r) => r.data.important))
    reasons.push("No hay afirmaciones importantes verificadas con sustento suficiente.");
  for (const claim of claims.filter(
    (r) => r.review !== "rejected" && r.data.important && !eligible.some((e) => e.id === r.id),
  ))
    reasons.push(`Afirmación ${claim.id}: pendiente, desactualizada o sin sustento suficiente.`);
  if (conflicts.length) reasons.push("Hay contradicciones sin resolver.");
  if (row.gaps.some((g) => g.blocking && !g.resolved))
    reasons.push("Hay lagunas bloqueantes sin resolver.");
  if (!sensitiveReviewCurrent)
    reasons.push(`Revisión humana sensible pendiente: ${risks.join(", ")}.`);
  return {
    inputHash,
    card: {
      eventId,
      version: row.lock_version,
      title: ctx.find(rssAvailable)?.title ?? "Acontecimiento sin fuentes vigentes",
      sources: evidence,
      claims,
      gaps: row.gaps,
      risks,
      conflicts,
      sensitiveReviewCurrent,
      sensitiveReviewReason: row.sensitive_review_reason,
      gate: { allowed: !reasons.length, reasons, eligibleClaimIds: eligible.map((c) => c.id) },
    },
  };
}
const read = factualSnapshotForQuality;
async function version(c: PoolClient, eventId: string, expected: number) {
  const row = (
    await c.query("SELECT lock_version FROM factual_cards WHERE event_id=$1 FOR UPDATE", [eventId])
  ).rows[0];
  if (!row || row.lock_version !== expected)
    throw new CmsError(409, "CONFLICT", "La ficha cambió; recarga antes de continuar.");
}
async function touch(c: PoolClient, eventId: string) {
  await c.query(
    "UPDATE factual_cards SET lock_version=lock_version+1,updated_at=now() WHERE event_id=$1",
    [eventId],
  );
}
export async function getFactCard(db: Pool, actor: Actor, eventId: string) {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    return (await read(c, eventId))?.card ?? null;
  });
}
export async function buildFactCard(db: Pool, actor: Actor, eventId: string) {
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const rows = await context(c, eventId);
    await c.query(
      "INSERT INTO factual_cards(event_id,created_by) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [eventId, current.id],
    );
    const existingCount = Number(
      (await c.query("SELECT count(*) AS n FROM factual_sources WHERE event_id=$1", [eventId]))
        .rows[0].n,
    );
    const known = (
      await c.query(
        "SELECT feed_id,item_id FROM factual_sources WHERE event_id=$1 AND kind='rss'",
        [eventId],
      )
    ).rows;
    for (const r of rows
      .filter(rssAvailable)
      .filter((r) => !known.some((s) => s.feed_id === r.feed_id && s.item_id === r.item_id))
      .slice(0, Math.max(0, 100 - existingCount)))
      await c.query(
        "INSERT INTO factual_sources(event_id,kind,feed_id,item_id,data,created_by,updated_by) VALUES($1,'rss',$2,$3,$4,$5,$5) ON CONFLICT(event_id,feed_id,item_id) DO NOTHING",
        [
          eventId,
          r.feed_id,
          r.item_id,
          JSON.stringify(pendingSource(r.medium, r.reported_url)),
          current.id,
        ],
      );
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_card_built", {
      eventId,
      candidateSources: rows.filter(rssAvailable).length,
    });
    return (await read(c, eventId))!.card;
  });
}
export async function saveFactSource(db: Pool, actor: Actor, eventId: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      id: z.string().uuid().nullable(),
      data: sourceSchema,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    await version(c, eventId, body.version);
    const old = body.id
      ? (
          await c.query<SourceRow>("SELECT * FROM factual_sources WHERE id=$1 AND event_id=$2", [
            body.id,
            eventId,
          ])
        ).rows[0]
      : null;
    if (body.id && !old) throw new CmsError(404, "NOT_FOUND", "Evidencia no encontrada.");
    const data = { ...body.data };
    if (
      data.authorized &&
      (!data.permissionExpiresAt ||
        Date.parse(data.permissionExpiresAt) <= Date.now() ||
        !data.checkedAt ||
        Date.parse(data.checkedAt) > Date.now())
    )
      throw new CmsError(
        400,
        "VALIDATION",
        "Comprueba fechas: permiso vigente y revisión no futura.",
      );
    if (!data.authorized) {
      data.excerpt = "";
      data.allowQuotes = false;
      data.quoteLimit = 0;
    }
    if (old?.kind === "rss") {
      data.excerpt = "";
      const r = (await context(c, eventId)).find(
        (r) => r.item_id === old.item_id && r.feed_id === old.feed_id,
      );
      if (
        data.authorized &&
        (!r || !rssAvailable(r) || (data.rssField === "summary" && !r.allow_summaries))
      )
        throw new CmsError(400, "SOURCE_UNAVAILABLE", "La evidencia RSS no tiene permiso vigente.");
      if (data.officialConfirmed && r?.kind !== "official")
        throw new CmsError(
          400,
          "VALIDATION",
          "El catálogo no identifica esta fuente como oficial.",
        );
    } else if (data.authorized && !data.excerpt.trim())
      throw new CmsError(
        400,
        "VALIDATION",
        "Registra solo un fragmento permitido y acotado del documento revisado manualmente.",
      );
    if (
      !old &&
      Number(
        (await c.query("SELECT count(*) AS n FROM factual_sources WHERE event_id=$1", [eventId]))
          .rows[0].n,
      ) >= 100
    )
      throw new CmsError(400, "LIMIT", "Máximo 100 evidencias por ficha.");
    if (
      (!old || old.kind === "document") &&
      (
        await c.query(
          "SELECT id FROM factual_sources WHERE event_id=$1 AND kind='document' AND data->>'url'=$2 AND ($3::uuid IS NULL OR id<>$3)",
          [eventId, data.url, old?.id ?? null],
        )
      ).rowCount
    )
      throw new CmsError(
        409,
        "DUPLICATE_SOURCE",
        "Este documento ya está registrado; actualiza su evidencia sin duplicar fragmentos.",
      );
    const id =
      old?.id ??
      (
        await c.query(
          "INSERT INTO factual_sources(event_id,kind,data,created_by,updated_by) VALUES($1,'document',$2,$3,$3) RETURNING id",
          [eventId, JSON.stringify(data), current.id],
        )
      ).rows[0].id;
    if (old)
      await c.query(
        "UPDATE factual_sources SET data=$2,updated_by=$3,updated_at=now() WHERE id=$1",
        [id, JSON.stringify(data), current.id],
      );
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_source_saved", {
      eventId,
      sourceId: id,
      kind: old?.kind ?? "document",
      authorized: data.authorized,
      official: data.officialConfirmed,
      independence: data.independenceConfirmed,
    });
    return { id };
  });
}
export async function addFactClaim(db: Pool, actor: Actor, eventId: string, input: unknown) {
  const body = z
    .object({ version: z.number().int().positive(), data: claimSchema })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    await version(c, eventId, body.version);
    const rows = (await c.query("SELECT id FROM factual_sources WHERE event_id=$1", [eventId]))
      .rows;
    if (body.data.citations.some((x) => !rows.some((r) => r.id === x.sourceId)))
      throw new CmsError(400, "VALIDATION", "Toda cita debe pertenecer a esta ficha.");
    if (
      Number(
        (await c.query("SELECT count(*) AS n FROM factual_claims WHERE event_id=$1", [eventId]))
          .rows[0].n,
      ) >= 100
    )
      throw new CmsError(400, "LIMIT", "Máximo 100 afirmaciones por ficha.");
    const id = (
      await c.query(
        "INSERT INTO factual_claims(event_id,data,created_by) VALUES($1,$2,$3) RETURNING id",
        [eventId, JSON.stringify(body.data), current.id],
      )
    ).rows[0].id;
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_claim_added", {
      eventId,
      claimId: id,
      kind: body.data.kind,
    });
    return { id };
  });
}
export async function reviewFactClaim(db: Pool, actor: Actor, eventId: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      id: z.string().uuid(),
      review: z.enum(["verified", "rejected"]),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    await version(c, eventId, body.version);
    const raw = (
      await c.query<ClaimRow>("SELECT * FROM factual_claims WHERE id=$1 AND event_id=$2", [
        body.id,
        eventId,
      ])
    ).rows[0];
    if (!raw) throw new CmsError(404, "NOT_FOUND", "Afirmación no encontrada.");
    const evidence = await sources(c, eventId, await context(c, eventId)),
      evaluation = evaluateClaim(raw.data, evidence);
    if (body.review === "verified" && evaluation.issues.length)
      throw new CmsError(422, "INSUFFICIENT_EVIDENCE", evaluation.issues.join(" "));
    await c.query(
      "UPDATE factual_claims SET review=$2,review_reason=$3,reviewed_hash=$4,reviewed_by=$5,reviewed_at=now() WHERE id=$1",
      [
        body.id,
        body.review,
        body.reason,
        body.review === "verified" ? approvalHash(raw.data, evidence) : null,
        current.id,
      ],
    );
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_claim_reviewed", {
      eventId,
      claimId: body.id,
      review: body.review,
      reason: body.reason,
      evidence: raw.data.citations.map((citation) => {
        const s = evidence.find((s) => s.id === citation.sourceId);
        return {
          sourceId: citation.sourceId,
          url: s?.url ?? null,
          publishedAt: s?.publishedAt ?? null,
          observedAt: s?.observedAt ?? null,
          signature: s?.signature ?? null,
        };
      }),
    });
  });
}
export async function saveFactGaps(db: Pool, actor: Actor, eventId: string, input: unknown) {
  const body = z
    .object({ version: z.number().int().positive(), gaps: gapsSchema })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    await version(c, eventId, body.version);
    await c.query("UPDATE factual_cards SET gaps=$2 WHERE event_id=$1", [
      eventId,
      JSON.stringify(body.gaps),
    ]);
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_gaps_saved", {
      eventId,
      count: body.gaps.length,
      unresolved: body.gaps.filter((g) => !g.resolved).length,
    });
  });
}
export async function reviewSensitiveFactCard(
  db: Pool,
  actor: Actor,
  eventId: string,
  input: unknown,
) {
  const body = z
    .object({ version: z.number().int().positive(), reason: z.string().trim().min(10).max(500) })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    await version(c, eventId, body.version);
    const result = (await read(c, eventId))!;
    await c.query(
      "UPDATE factual_cards SET sensitive_review_hash=$2,sensitive_review_reason=$3,sensitive_review_by=$4,sensitive_review_at=now() WHERE event_id=$1",
      [eventId, result.inputHash, body.reason, current.id],
    );
    await touch(c, eventId);
    await recordCmsAudit(c, current, null, null, "fact_sensitive_reviewed", {
      eventId,
      inputHash: result.inputHash,
      risks: result.card.risks,
      reason: body.reason,
    });
  });
}
export async function prepareDraftingInput(db: Pool, actor: Actor, eventId: string) {
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const result = await read(c, eventId);
    if (!result)
      throw new CmsError(
        422,
        "FACT_CARD_REQUIRED",
        "Construye y verifica la ficha factual antes de redactar.",
      );
    const { card } = result;
    const claims = card.gate.allowed
      ? card.claims
          .filter((c) => card.gate.eligibleClaimIds.includes(c.id))
          .map((c) => ({
            id: c.id,
            kind: c.data.kind,
            subject: c.data.subject,
            predicate: c.data.predicate,
            scope: c.data.scope,
            value: c.data.value,
            unit: c.data.unit,
            statement: c.data.statement,
            quote: c.quoteText,
            confidence: c.confidence,
            citations: c.data.citations
              .filter((x) => x.stance === "supports")
              .map((x) => {
                const s = card.sources.find((s) => s.id === x.sourceId)!;
                return {
                  sourceId: s.id,
                  url: s.url,
                  medium: s.data.medium,
                  publishedAt: s.publishedAt,
                  observedAt: s.observedAt,
                };
              }),
          }))
      : [];
    await recordCmsAudit(
      c,
      current,
      null,
      null,
      card.gate.allowed ? "fact_drafting_input_prepared" : "fact_drafting_abstained",
      {
        eventId,
        inputHash: result.inputHash,
        claimIds: claims.map((c) => c.id),
        reasons: card.gate.reasons,
      },
    );
    return {
      allowed: card.gate.allowed,
      reasons: card.gate.reasons,
      eventId,
      inputHash: result.inputHash,
      claims,
      generatedProse: false as const,
    };
  });
}
export async function requireDraftingFacts(db: Pool, actor: Actor, eventId: string) {
  const result = await prepareDraftingInput(db, actor, eventId);
  if (!result.allowed) throw new CmsError(422, "INSUFFICIENT_EVIDENCE", result.reasons.join(" "));
  return result;
}
