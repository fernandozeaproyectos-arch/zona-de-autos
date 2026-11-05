import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import {
  requireActiveActor,
  recordCmsAudit,
  lockCmsArticle,
  insertCmsRevision,
} from "../cms/service.server.ts";
import {
  isReviewer,
  blockSchema,
  type Actor,
  type ArticleDocument,
  type Source,
  type Media,
} from "../cms/model.ts";
import { factualSnapshotForQuality } from "../facts/service.server.ts";
import {
  articleText,
  evaluateQuality,
  policySchema,
  type QualityResult,
  type FactReference,
} from "./engine.ts";
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
export const checklistKeys = [
  "names",
  "dates",
  "figures",
  "coherence",
  "sources",
  "mediaRights",
  "originality",
  "seo",
] as const;
export const checklistLabels: Record<(typeof checklistKeys)[number], string> = {
  names: "Nombres, marcas y atribuciones",
  dates: "Fechas y zona horaria",
  figures: "Cifras y unidades",
  coherence: "Coherencia y contexto",
  sources: "Fuentes y sustento",
  mediaRights: "Derechos de imágenes y otros medios",
  originality: "Originalidad, citas y similitud",
  seo: "SEO y accesibilidad",
};
interface Article {
  id: string;
  owner_id: string;
  state: string;
  lock_version: number;
  current_revision_id: string;
}
interface Run {
  id: string;
  revision_id: string;
  input_hash: string;
  result: QualityResult;
  created_at: string;
}
async function actorArticle(c: PoolClient, actor: Actor, id: string, write = false) {
  const a = await requireActiveActor(c, actor);
  const article = (
    await c.query<Article>(
      `SELECT * FROM cms_articles WHERE id=$1 ${write ? "FOR UPDATE" : "FOR SHARE"}`,
      [id],
    )
  ).rows[0];
  if (!article) throw new CmsError(404, "NOT_FOUND", "Artículo no encontrado.");
  if (!isReviewer(a.role) && article.owner_id !== a.id)
    throw new CmsError(403, "FORBIDDEN", "No puedes acceder a este artículo.");
  return { actor: a, article };
}
async function serial(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(731903833)");
}
async function snapshot(c: PoolClient, article: Article) {
  const revision = (
      await c.query("SELECT document,created_by FROM cms_revisions WHERE id=$1", [
        article.current_revision_id,
      ])
    ).rows[0],
    doc = revision.document as ArticleDocument;
  const sources = (
    await c.query<Source>(
      "SELECT id,title,url,license,verified FROM cms_sources WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE",
      [doc.sourceIds],
    )
  ).rows;
  const mediaIds = [
    ...new Set([
      ...(doc.coverMediaId ? [doc.coverMediaId] : []),
      ...(doc.seo?.socialMediaId ? [doc.seo.socialMediaId] : []),
      ...doc.blocks.filter((b) => b.type === "image" || b.type === "video").map((b) => b.mediaId),
    ]),
  ];
  const media = (
    await c.query<Media>(
      "SELECT id,url,alt,license,attribution,mime_type,captions_url,width,height,responsive_variants FROM cms_media WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE",
      [mediaIds],
    )
  ).rows.map((row) => {
    const { width, height, responsive_variants, ...base } = row;
    return {
      ...base,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      ...(responsive_variants?.length ? { responsive_variants } : {}),
    };
  });
  const where =
    "a.id<>$1 AND a.state<>'archived' AND (r.id=a.current_revision_id OR r.id=a.published_revision_id)";
  const candidateCount = Number(
    (
      await c.query(
        `SELECT count(*) AS n FROM cms_revisions r JOIN cms_articles a ON a.id=r.article_id WHERE ${where}`,
        [article.id],
      )
    ).rows[0].n,
  );
  const rows = (
    await c.query(
      `SELECT a.id,r.id AS revision_id,r.document FROM cms_revisions r JOIN cms_articles a ON a.id=r.article_id WHERE ${where} ORDER BY r.created_at DESC,r.id LIMIT 200`,
      [article.id],
    )
  ).rows;
  const candidates = rows.map((r) => ({
    id: r.id,
    revisionId: r.revision_id,
    text: articleText(r.document, false),
  }));
  const rssWhere = "f.authorized AND f.state IN ('active','paused')";
  const snippetCount = Number(
    (
      await c.query(
        `SELECT count(*) AS n FROM rss_feed_items s JOIN rss_feeds f ON f.id=s.feed_id WHERE ${rssWhere}`,
      )
    ).rows[0].n,
  );
  const snippets = (
    await c.query(
      `SELECT s.feed_id::text||':'||s.item_id::text AS id,CASE WHEN f.allow_summaries THEN s.summary ELSE s.title END AS text FROM rss_feed_items s JOIN rss_feeds f ON f.id=s.feed_id WHERE ${rssWhere} ORDER BY s.last_seen_at DESC,s.item_id,s.feed_id LIMIT 200`,
    )
  ).rows;
  const context = (
    await c.query("SELECT event_id FROM cms_article_quality_context WHERE article_id=$1", [
      article.id,
    ])
  ).rows[0];
  let facts: FactReference | null = null;
  if (context?.event_id) {
    const f = await factualSnapshotForQuality(c, context.event_id);
    if (f) {
      const eligible = f.card.claims.filter((x) => f.card.gate.eligibleClaimIds.includes(x.id));
      facts = {
        risks: f.card.risks,
        allowed: f.card.gate.allowed,
        inputHash: f.inputHash,
        subjects: eligible.map((x) => x.data.subject),
        numbers: eligible
          .filter((x) => x.data.unit)
          .map((x) => ({ value: x.data.value, unit: x.data.unit })),
        quotes: eligible
          .filter((x) => x.quoteText)
          .map((x) => ({ text: x.quoteText!, attribution: x.data.subject })),
        reasons: f.card.gate.reasons,
      };
    } else
      facts = {
        allowed: false,
        inputHash: "missing",
        subjects: [],
        numbers: [],
        quotes: [],
        reasons: ["Ficha factual no construida."],
      };
  }
  const policy = (
    await c.query("SELECT id::text,settings FROM cms_quality_policies ORDER BY id DESC LIMIT 1")
  ).rows[0];
  const result = evaluateQuality(
    { document: doc, sources, media, candidates, candidateCount, snippets, snippetCount, facts },
    policySchema.parse(policy.settings),
  );
  const inputHash = hash({
    algorithm: result.algorithm,
    revisionId: article.current_revision_id,
    doc,
    sources,
    media,
    eventId: context?.event_id ?? null,
    factualHash: facts?.inputHash ?? null,
    policy,
    findings: result.findings,
    risks: result.risks,
  });
  return {
    result,
    inputHash,
    policyId: policy.id,
    createdBy: revision.created_by,
    doc,
    eventId: context?.event_id ?? null,
  };
}
async function latest(c: PoolClient, id: string) {
  return (
    (
      await c.query<Run>(
        "SELECT * FROM cms_quality_runs WHERE article_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1",
        [id],
      )
    ).rows[0] ?? null
  );
}
async function approval(c: PoolClient, runId: string) {
  return (
    (
      await c.query(
        "SELECT q.*,u.display_name AS actor_name,u.active,u.role FROM cms_quality_reviews q JOIN cms_users u ON u.id=q.actor_id WHERE run_id=$1 ORDER BY q.created_at DESC,q.id DESC LIMIT 1",
        [runId],
      )
    ).rows[0] ?? null
  );
}
export async function requireQualityApproval(c: PoolClient, article: Article) {
  await serial(c);
  const s = await snapshot(c, article),
    run = await latest(c, article.id);
  if (s.result.findings.some((f) => f.severity === "error"))
    throw new CmsError(
      422,
      "QUALITY_ERRORS",
      "El artículo tiene errores confirmados de control; corrige antes de aprobar o publicar.",
    );
  if (!run || run.revision_id !== article.current_revision_id || run.input_hash !== s.inputHash)
    throw new CmsError(
      409,
      "QUALITY_STALE",
      "Ejecuta el control de calidad sobre la revisión y evidencia actuales.",
    );
  const review = await approval(c, run.id);
  if (
    !review ||
    review.decision !== "approve" ||
    !review.active ||
    !isReviewer(review.role) ||
    review.actor_id === s.createdBy
  )
    throw new CmsError(
      403,
      "QUALITY_REVIEW_REQUIRED",
      "Se requiere aprobación humana independiente del control de calidad.",
    );
  if (s.result.risks.length && !review.high_risk_approved)
    throw new CmsError(
      403,
      "HIGH_RISK_REVIEW_REQUIRED",
      "El contenido de alto riesgo requiere aprobación explícita.",
    );
  return run.id;
}
export async function qualityOverview(db: Pool, actor: Actor, id: string) {
  return transaction(db, async (c) => {
    const { article } = await actorArticle(c, actor, id);
    const s = await snapshot(c, article),
      run = await latest(c, id);
    const reviews = run
      ? (
          await c.query(
            "SELECT q.id,q.decision,q.reason,q.high_risk_approved,q.created_at,u.display_name AS actor_name FROM cms_quality_reviews q JOIN cms_users u ON u.id=q.actor_id WHERE q.run_id=$1 ORDER BY q.created_at DESC,q.id DESC LIMIT 50",
            [run.id],
          )
        ).rows
      : [];
    const history = (
      await c.query(
        "SELECT id,revision_id,policy_id::text,result,created_at FROM cms_quality_runs WHERE article_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50",
        [id],
      )
    ).rows;
    const requests = (
      await c.query(
        "SELECT id,revision_id,section_index,state,reason,created_at FROM cms_section_regeneration_requests WHERE article_id=$1 ORDER BY created_at DESC LIMIT 50",
        [id],
      )
    ).rows;
    return {
      currentRevisionId: article.current_revision_id,
      version: article.lock_version,
      computed: s.result,
      run,
      current:
        !!run && run.revision_id === article.current_revision_id && run.input_hash === s.inputHash,
      reviews,
      history,
      requests,
      eventId: s.eventId,
      policyId: s.policyId,
    };
  });
}
export async function runQuality(db: Pool, actor: Actor, id: string, input: unknown) {
  const body = z.object({ version: z.number().int().positive() }).strict().parse(input);
  return transaction(db, async (c) => {
    const { actor: a, article } = await actorArticle(c, actor, id, true);
    if (article.lock_version !== body.version)
      throw new CmsError(409, "CONFLICT", "El artículo cambió; recarga.");
    await serial(c);
    const s = await snapshot(c, article);
    const runId = (
      await c.query(
        "INSERT INTO cms_quality_runs(article_id,revision_id,policy_id,input_hash,result,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
        [id, article.current_revision_id, s.policyId, s.inputHash, JSON.stringify(s.result), a.id],
      )
    ).rows[0].id;
    if (
      s.result.requiresVerification &&
      !["requires_verification", "published", "archived"].includes(article.state)
    )
      await c.query(
        "UPDATE cms_articles SET state='requires_verification',approved_revision_id=NULL,scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
        [id],
      );
    await recordCmsAudit(c, a, id, article.current_revision_id, "quality_run", {
      runId,
      inputHash: s.inputHash,
      policyId: s.policyId,
      score: s.result.score,
      errors: s.result.findings.filter((f) => f.severity === "error").map((f) => f.id),
      alerts: s.result.findings.filter((f) => f.severity === "alert").map((f) => f.id),
    });
    return { runId, result: s.result };
  });
}
export async function reviewQuality(db: Pool, actor: Actor, id: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      runId: z.string().uuid(),
      decision: z.enum(["approve", "reject"]),
      reason: z.string().trim().min(10).max(1000),
      acknowledgedAlerts: z.array(z.string().max(180)).max(1000),
      highRiskApproved: z.boolean(),
      checklist: z
        .object({
          names: z.boolean(),
          dates: z.boolean(),
          figures: z.boolean(),
          coherence: z.boolean(),
          sources: z.boolean(),
          mediaRights: z.boolean(),
          originality: z.boolean(),
          seo: z.boolean(),
        })
        .strict(),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const { actor: a, article } = await actorArticle(c, actor, id, true);
    if (!isReviewer(a.role))
      throw new CmsError(403, "FORBIDDEN", "Solo un revisor puede aprobar o rechazar calidad.");
    if (article.lock_version !== body.version)
      throw new CmsError(409, "CONFLICT", "El artículo cambió; recarga.");
    await serial(c);
    const run = await latest(c, id),
      s = await snapshot(c, article);
    if (
      !run ||
      run.id !== body.runId ||
      run.revision_id !== article.current_revision_id ||
      run.input_hash !== s.inputHash
    )
      throw new CmsError(
        409,
        "QUALITY_STALE",
        "El control no corresponde a la evidencia actual; vuelve a ejecutarlo.",
      );
    if (body.decision === "approve") {
      if (s.createdBy === a.id)
        throw new CmsError(403, "INDEPENDENT_REVIEW", "Otra persona debe aprobar esta revisión.");
      if (s.result.findings.some((f) => f.severity === "error"))
        throw new CmsError(
          422,
          "QUALITY_ERRORS",
          "Los errores confirmados no se pueden omitir mediante una aprobación.",
        );
      if (
        checklistKeys.some((k) => !body.checklist[k]) ||
        s.result.findings
          .filter((f) => f.severity === "alert")
          .some((f) => !body.acknowledgedAlerts.includes(f.id))
      )
        throw new CmsError(
          422,
          "QUALITY_CHECKLIST_REQUIRED",
          "Revisa la lista completa y documenta todas las alertas.",
        );
      if (s.result.risks.length && !body.highRiskApproved)
        throw new CmsError(
          403,
          "HIGH_RISK_REVIEW_REQUIRED",
          "Aprueba explícitamente el alto riesgo después de revisarlo.",
        );
    }
    await c.query(
      "INSERT INTO cms_quality_reviews(run_id,actor_id,decision,reason,acknowledged_alerts,checklist,high_risk_approved) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        run.id,
        a.id,
        body.decision,
        body.reason,
        JSON.stringify(body.acknowledgedAlerts),
        JSON.stringify(body.checklist),
        body.highRiskApproved,
      ],
    );
    if (body.decision === "reject" && !["published", "archived"].includes(article.state))
      await c.query(
        "UPDATE cms_articles SET state='requires_verification',approved_revision_id=NULL,scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
        [id],
      );
    await recordCmsAudit(c, a, id, article.current_revision_id, `quality_${body.decision}`, {
      runId: run.id,
      inputHash: s.inputHash,
      reason: body.reason,
      alerts: body.acknowledgedAlerts,
      highRiskApproved: body.highRiskApproved,
    });
  });
}
export async function setQualityContext(db: Pool, actor: Actor, id: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      eventId: z.string().uuid().nullable(),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const { actor: a, article } = await actorArticle(c, actor, id, true);
    if (!isReviewer(a.role))
      throw new CmsError(403, "FORBIDDEN", "Solo el editor vincula la ficha factual.");
    if (article.lock_version !== body.version)
      throw new CmsError(409, "CONFLICT", "El artículo cambió.");
    await c.query(
      "INSERT INTO cms_article_quality_context(article_id,event_id,updated_by,reason) VALUES($1,$2,$3,$4) ON CONFLICT(article_id) DO UPDATE SET event_id=EXCLUDED.event_id,updated_by=EXCLUDED.updated_by,reason=EXCLUDED.reason,updated_at=now()",
      [id, body.eventId, a.id, body.reason],
    );
    await c.query("UPDATE cms_articles SET lock_version=lock_version+1 WHERE id=$1", [id]);
    await recordCmsAudit(c, a, id, article.current_revision_id, "quality_context_changed", {
      eventId: body.eventId,
      reason: body.reason,
    });
  });
}
export async function correctSection(db: Pool, actor: Actor, id: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      index: z.number().int().min(0).max(99),
      block: blockSchema,
      reason: z.string().trim().min(5).max(1000),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const a = await requireActiveActor(c, actor);
    if (!isReviewer(a.role))
      throw new CmsError(403, "FORBIDDEN", "Solo el editor corrige secciones desde calidad.");
    const article = await lockCmsArticle(c, a, id, body.version);
    if (article.state === "archived")
      throw new CmsError(409, "STATE", "Restaura el borrador antes de corregir.");
    const old = (
      await c.query("SELECT version,document FROM cms_revisions WHERE id=$1", [
        article.current_revision_id,
      ])
    ).rows[0];
    if (!old.document.blocks[body.index])
      throw new CmsError(400, "VALIDATION", "Sección no encontrada.");
    const doc = {
      ...old.document,
      blocks: old.document.blocks.map((b: unknown, i: number) =>
        i === body.index ? body.block : b,
      ),
    };
    const revision = await insertCmsRevision(c, a, id, old.version + 1, doc);
    await c.query(
      "UPDATE cms_articles SET current_revision_id=$2,state='draft',approved_revision_id=NULL,scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
      [id, revision],
    );
    await recordCmsAudit(c, a, id, revision, "quality_section_corrected", {
      previousRevision: article.current_revision_id,
      index: body.index,
      reason: body.reason,
    });
  });
}
export async function requestSectionRegeneration(
  db: Pool,
  actor: Actor,
  id: string,
  input: unknown,
) {
  const body = z
    .object({
      version: z.number().int().positive(),
      index: z.number().int().min(0).max(99),
      instructions: z.string().trim().min(5).max(1000),
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const { actor: a, article } = await actorArticle(c, actor, id, true);
    if (!isReviewer(a.role))
      throw new CmsError(403, "FORBIDDEN", "Solo el editor solicita regeneración.");
    if (article.lock_version !== body.version)
      throw new CmsError(409, "CONFLICT", "La revisión cambió.");
    const doc = (
      await c.query("SELECT document FROM cms_revisions WHERE id=$1", [article.current_revision_id])
    ).rows[0].document;
    if (!doc.blocks[body.index]) throw new CmsError(400, "VALIDATION", "Sección no encontrada.");
    const requestId = (
      await c.query(
        "INSERT INTO cms_section_regeneration_requests(article_id,revision_id,section_index,instructions,actor_id) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [id, article.current_revision_id, body.index, body.instructions, a.id],
      )
    ).rows[0].id;
    await recordCmsAudit(c, a, id, article.current_revision_id, "quality_regeneration_blocked", {
      requestId,
      index: body.index,
      reason: "PROVIDER_NOT_CONFIGURED",
    });
    return { requestId, state: "blocked", reason: "PROVIDER_NOT_CONFIGURED", changed: false };
  });
}
