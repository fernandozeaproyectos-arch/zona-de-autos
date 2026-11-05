import { embedSource } from "../community/media.ts";
import { mediaDimensionsSchema } from "../seo/media.ts";
import type { Pool, PoolClient } from "pg";
import { CmsError, transaction } from "./database.server.ts";
import { hashPassword } from "./auth.server.ts";
import {
  cancelPublicationJobs,
  queuePublication,
  reconcilePublicationQueue,
  operationsContext,
  publicationBlock,
  requirePublicationCapacity,
  recordPublication,
} from "../operations/guard.server.ts";
import { publicationBackoff } from "../operations/policy.ts";
import { requireQualityApproval } from "../quality/service.server.ts";
import {
  documentSchema,
  isReviewer,
  type Actor,
  type ArticleDocument,
  type ArticleDetail,
  type ArticleSummary,
  type ArticleState,
  type References,
  type Role,
} from "./model.ts";

type Row = {
  id: string;
  owner_id: string;
  state: ArticleState;
  lock_version: number;
  current_revision_id: string;
  approved_revision_id: string | null;
  published_revision_id: string | null;
  scheduled_at: Date | null;
  scheduled_by: string | null;
};
function deny(): never {
  throw new CmsError(403, "FORBIDDEN", "No tienes permiso para esta operación.");
}
async function freshActor(client: PoolClient, actor: Actor): Promise<Actor> {
  const user = (
    await client.query<{ id: string; display_name: string; role: Role }>(
      "SELECT id,display_name,role FROM cms_users WHERE id=$1 AND active FOR SHARE",
      [actor.id],
    )
  ).rows[0];
  if (!user) deny();
  return { id: user.id, displayName: user.display_name, role: user.role };
}
function canRead(actor: Actor, article: Row) {
  if (!isReviewer(actor.role) && article.owner_id !== actor.id) deny();
}
async function articleForUpdate(
  client: PoolClient,
  actor: Actor,
  id: string,
  version: number,
): Promise<Row> {
  const article = (
    await client.query<Row>("SELECT * FROM cms_articles WHERE id=$1 FOR UPDATE", [id])
  ).rows[0];
  if (!article) throw new CmsError(404, "NOT_FOUND", "Artículo no encontrado.");
  canRead(actor, article);
  if (article.lock_version !== version)
    throw new CmsError(
      409,
      "CONFLICT",
      "Existe una versión más reciente. Recarga antes de continuar.",
    );
  return article;
}
async function audit(
  client: PoolClient,
  actor: Actor,
  articleId: string | null,
  revisionId: string | null,
  action: string,
  details: Record<string, unknown> = {},
) {
  await client.query(
    "INSERT INTO cms_audit(actor_id,article_id,revision_id,action,details) VALUES($1,$2,$3,$4,$5)",
    [actor.id, articleId, revisionId, action, JSON.stringify(details)],
  );
}
async function validateReferences(client: PoolClient, actor: Actor, doc: ArticleDocument) {
  const author = (
    await client.query<{ user_id: string }>(
      "SELECT a.user_id FROM cms_authors a JOIN cms_users u ON u.id=a.user_id WHERE a.id=$1 AND u.active",
      [doc.authorId],
    )
  ).rows[0];
  if (!author || (!isReviewer(actor.role) && author.user_id !== actor.id)) deny();
  if (
    !(
      await client.query("SELECT id FROM cms_terms WHERE id=$1 AND kind='category'", [
        doc.categoryId,
      ])
    ).rowCount
  )
    throw new CmsError(400, "VALIDATION", "Selecciona una categoría válida.");
  for (const [table, ids, kind] of [
    ["cms_terms", doc.tagIds, "tag"],
    ["cms_sources", doc.sourceIds, null],
    [
      "cms_media",
      [
        ...(doc.coverMediaId ? [doc.coverMediaId] : []),
        ...(doc.seo?.socialMediaId ? [doc.seo.socialMediaId] : []),
        ...doc.blocks.filter((b) => b.type === "image" || b.type === "video").map((b) => b.mediaId),
      ],
      null,
    ],
  ] as const) {
    const unique = [...new Set(ids)];
    const found = await client.query(
      `SELECT id FROM ${table} WHERE id=ANY($1::uuid[])${kind ? " AND kind='tag'" : ""}`,
      [unique],
    );
    if (found.rows.length !== unique.length)
      throw new CmsError(400, "VALIDATION", "Una etiqueta, fuente o medio ya no existe.");
  }
  const vehicleIds = [...new Set(doc.vehicleIds ?? [])];
  if (
    (await client.query("SELECT id FROM vehicle_entities WHERE id=ANY($1::uuid[])", [vehicleIds]))
      .rowCount !== vehicleIds.length
  )
    throw new CmsError(400, "VEHICLE_REFERENCE", "Un vehículo seleccionado no existe.");
  const mediaIds = [
    ...(doc.coverMediaId ? [doc.coverMediaId] : []),
    ...(doc.seo?.socialMediaId ? [doc.seo.socialMediaId] : []),
    ...doc.blocks.filter((b) => b.type === "image" || b.type === "video").map((b) => b.mediaId),
  ];
  const assets = (
    await client.query<{ id: string; mime_type: string }>(
      "SELECT id,mime_type FROM cms_media WHERE id=ANY($1::uuid[])",
      [mediaIds],
    )
  ).rows;
  if (
    doc.coverMediaId &&
    !assets.find((m) => m.id === doc.coverMediaId)?.mime_type.startsWith("image/")
  )
    throw new CmsError(400, "VALIDATION", "La portada requiere una imagen registrada.");
  if (
    doc.seo?.socialMediaId &&
    !assets.find((m) => m.id === doc.seo!.socialMediaId)?.mime_type.startsWith("image/")
  )
    throw new CmsError(400, "VALIDATION", "La imagen social requiere una imagen registrada.");
  for (const block of doc.blocks)
    if (block.type === "image" || block.type === "video") {
      const type = assets.find((m) => m.id === block.mediaId)?.mime_type;
      if (!type?.startsWith(block.type === "image" ? "image/" : "video/"))
        throw new CmsError(400, "VALIDATION", "El tipo del medio no corresponde al bloque.");
    }
}
async function insertRevision(
  client: PoolClient,
  actor: Actor,
  id: string,
  version: number,
  doc: ArticleDocument,
): Promise<string> {
  await validateReferences(client, actor, doc);
  const revision = (
    await client.query<{ id: string }>(
      "INSERT INTO cms_revisions(article_id,version,author_id,category_id,document,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
      [id, version, doc.authorId, doc.categoryId, JSON.stringify(doc), actor.id],
    )
  ).rows[0]!.id;
  for (const [table, column, ids] of [
    ["cms_revision_terms", "term_id", doc.tagIds],
    ["cms_revision_sources", "source_id", doc.sourceIds],
    [
      "cms_revision_media",
      "media_id",
      [
        ...(doc.coverMediaId ? [doc.coverMediaId] : []),
        ...(doc.seo?.socialMediaId ? [doc.seo.socialMediaId] : []),
        ...doc.blocks.filter((b) => b.type === "image" || b.type === "video").map((b) => b.mediaId),
      ],
    ],
  ] as const)
    for (const ref of new Set(ids))
      await client.query(`INSERT INTO ${table}(revision_id,${column}) VALUES($1,$2)`, [
        revision,
        ref,
      ]);
  for (const vehicleId of new Set(doc.vehicleIds ?? []))
    await client.query("INSERT INTO vehicle_article_links(revision_id,entity_id) VALUES($1,$2)", [
      revision,
      vehicleId,
    ]);
  return revision;
}
async function publicationChecks(client: PoolClient, article: Row) {
  const revision = (
    await client.query<{ document: ArticleDocument; created_by: string }>(
      "SELECT document,created_by FROM cms_revisions WHERE id=$1",
      [article.current_revision_id],
    )
  ).rows[0]!;
  const doc = documentSchema.parse(revision.document);
  if (!doc.blocks.length || !doc.excerpt.trim() || !doc.sourceIds.length)
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "La publicación requiere contenido, resumen y al menos una fuente verificada.",
    );
  const format = doc.format ?? "noticia";
  if (
    doc.affiliate &&
    (!doc.affiliate.authorized ||
      doc.affiliate.disclosure.trim().length < 20 ||
      !doc.affiliate.links.length)
  )
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "La afiliación exige acuerdo autorizado, declaración visible de al menos 20 caracteres y enlaces válidos.",
    );
  const required: Partial<Record<typeof format, string>> = {
    ranking: "ranking",
    guia: "step",
    entrevista: "qa",
    comparativa: "comparison",
  };
  if (required[format] && !doc.blocks.some((block) => block.type === required[format]))
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "Completa los bloques propios de la plantilla elegida.",
    );
  if (
    (format === "ranking" || doc.blocks.some((b) => b.type === "ranking")) &&
    (!doc.rankingMethodology || doc.rankingMethodology.asOf > new Date().toISOString().slice(0, 10))
  )
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "El ranking requiere metodología, alcance, fecha no futura, criterios y limitaciones.",
    );
  if (format === "analisis" && !doc.keyPoints?.length)
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "El análisis requiere al menos un punto clave.",
    );
  if (format === "patrocinado" && !doc.sponsor?.name.trim())
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "El contenido patrocinado requiere identificar al patrocinador.",
    );
  const count = (
    await client.query(
      "SELECT id FROM cms_sources WHERE id=ANY($1::uuid[]) AND verified AND length(trim(license))>0 FOR SHARE",
      [[...new Set(doc.sourceIds)]],
    )
  ).rowCount;
  if (count !== new Set(doc.sourceIds).size)
    throw new CmsError(
      400,
      "VERIFICATION_REQUIRED",
      "Todas las fuentes deben estar verificadas y tener derechos documentados.",
    );
  return revision;
}
export async function references(db: Pool, actor: Actor): Promise<References> {
  return transaction(db, async (c) => {
    await freshActor(c, actor);
    return {
      terms: (await c.query("SELECT * FROM cms_terms ORDER BY kind,name")).rows,
      authors: (
        await c.query(
          "SELECT a.* FROM cms_authors a JOIN cms_users u ON u.id=a.user_id WHERE u.active ORDER BY a.name",
        )
      ).rows,
      sources: (
        await c.query(
          "SELECT id,title,url,license,verified FROM cms_sources ORDER BY created_at DESC LIMIT 500",
        )
      ).rows,
      media: (
        await c.query(
          "SELECT id,url,alt,license,attribution,mime_type,captions_url,width,height,responsive_variants FROM cms_media ORDER BY created_at DESC LIMIT 500",
        )
      ).rows,
    };
  });
}
export async function listArticles(db: Pool, actor: Actor): Promise<ArticleSummary[]> {
  return transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    return (
      await c.query(
        "SELECT a.id,a.slug,a.state,a.lock_version,a.owner_id,a.updated_at,r.document->>'title' AS title FROM cms_articles a JOIN cms_revisions r ON r.id=a.current_revision_id WHERE ($1::boolean OR a.owner_id=$2) ORDER BY a.updated_at DESC LIMIT 200",
        [isReviewer(current.role), current.id],
      )
    ).rows;
  });
}
export async function articleDetail(db: Pool, actor: Actor, id: string): Promise<ArticleDetail> {
  return transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    const article = (await c.query<Row>("SELECT * FROM cms_articles WHERE id=$1 FOR SHARE", [id]))
      .rows[0];
    if (!article) throw new CmsError(404, "NOT_FOUND", "Artículo no encontrado.");
    canRead(current, article);
    const history = (
      await c.query(
        "SELECT id,version,document,created_by,created_at FROM cms_revisions WHERE article_id=$1 ORDER BY version DESC",
        [id],
      )
    ).rows;
    const events = (
      await c.query(
        "SELECT e.id,e.action,e.details,e.occurred_at,u.display_name AS actor_name FROM cms_audit e JOIN cms_users u ON u.id=e.actor_id WHERE e.article_id=$1 ORDER BY e.id DESC",
        [id],
      )
    ).rows;
    return {
      ...article,
      slug: history[0].document.slug,
      title: history[0].document.title,
      updated_at: (await c.query("SELECT updated_at FROM cms_articles WHERE id=$1", [id])).rows[0]
        .updated_at,
      revision: history.find((r) => r.id === article.current_revision_id),
      history,
      audit: events,
    } as ArticleDetail;
  });
}
export async function createArticle(db: Pool, actor: Actor, input: unknown): Promise<string> {
  const doc = documentSchema.parse(input);
  return transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    const id = (
      await c.query<{ id: string }>(
        "INSERT INTO cms_articles(owner_id,slug) VALUES($1,$2) RETURNING id",
        [current.id, doc.slug],
      )
    ).rows[0]!.id;
    const revision = await insertRevision(c, current, id, 1, doc);
    await c.query("UPDATE cms_articles SET current_revision_id=$2 WHERE id=$1", [id, revision]);
    await audit(c, current, id, revision, "draft_created");
    return id;
  });
}
export async function saveArticle(
  db: Pool,
  actor: Actor,
  id: string,
  version: number,
  input: unknown,
): Promise<void> {
  const doc = documentSchema.parse(input);
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    const article = await articleForUpdate(c, current, id, version);
    if (!isReviewer(current.role) && article.state !== "draft") deny();
    if (article.state === "archived")
      throw new CmsError(
        409,
        "INVALID_TRANSITION",
        "Restaura el artículo como borrador antes de editar.",
      );
    const previous = await c.query<{ version: number }>(
      "SELECT version FROM cms_revisions WHERE id=$1",
      [article.current_revision_id],
    );
    const revision = await insertRevision(c, current, id, previous.rows[0]!.version + 1, doc);
    await c.query(
      "UPDATE cms_articles SET slug=$2,current_revision_id=$3,approved_revision_id=NULL,state='draft',scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
      [id, doc.slug, revision],
    );
    await cancelPublicationJobs(c, id, "REVISION_SAVED");
    await audit(c, current, id, revision, "revision_saved", {
      previousRevision: article.current_revision_id,
    });
  });
}
export async function transition(
  db: Pool,
  actor: Actor,
  id: string,
  version: number,
  target: ArticleState,
  scheduledAt?: string,
): Promise<void> {
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    const article = await articleForUpdate(c, current, id, version);
    const allowed: Record<ArticleState, ArticleState[]> = {
      draft: ["requires_verification", "archived"],
      requires_verification: ["draft", "approved", "archived"],
      approved: ["draft", "scheduled", "published", "archived"],
      scheduled: ["draft", "approved", "archived"],
      published: ["draft", "archived"],
      archived: ["draft"],
    };
    if (!allowed[article.state].includes(target))
      throw new CmsError(409, "INVALID_TRANSITION", "Transición editorial no permitida.");
    if (
      !isReviewer(current.role) &&
      !(target === "requires_verification" && article.state === "draft") &&
      !(target === "draft" && article.state === "requires_verification")
    )
      deny();
    let qualityRunId: string | null = null;
    if (["approved", "published", "scheduled"].includes(target)) {
      const revision = await publicationChecks(c, article);
      if (target === "approved" && revision.created_by === current.id)
        throw new CmsError(403, "INDEPENDENT_REVIEW", "Otra persona debe aprobar la revisión.");
      if (target !== "approved" && article.approved_revision_id !== article.current_revision_id)
        throw new CmsError(409, "VERIFICATION_REQUIRED", "La revisión actual no está aprobada.");
      qualityRunId = await requireQualityApproval(
        c,
        article as Row & { current_revision_id: string },
      );
    }
    let scheduled: string | null = null;
    if (target === "scheduled") {
      if (
        !scheduledAt ||
        !Number.isFinite(Date.parse(scheduledAt)) ||
        Date.parse(scheduledAt) <= Date.now()
      )
        throw new CmsError(400, "VALIDATION", "La fecha programada debe estar en el futuro.");
      scheduled = new Date(scheduledAt).toISOString();
    }
    if (target === "published") await requirePublicationCapacity(c, article.current_revision_id);
    if (target === "scheduled")
      await queuePublication(c, id, article.current_revision_id, scheduled!, current.id);
    else await cancelPublicationJobs(c, id, `STATE_${target.toUpperCase()}`);
    await c.query(
      `UPDATE cms_articles SET state=$2, lock_version=lock_version+1,updated_at=now(),
   approved_revision_id=CASE WHEN $2='approved' THEN current_revision_id WHEN $2='draft' THEN NULL ELSE approved_revision_id END,
   published_revision_id=CASE WHEN $2='published' THEN current_revision_id WHEN $2='archived' THEN NULL ELSE published_revision_id END,
   published_at=CASE WHEN $2='published' THEN now() ELSE published_at END,
   scheduled_at=$3, scheduled_by=CASE WHEN $2='scheduled' THEN $4::uuid ELSE NULL END WHERE id=$1`,
      [id, target, scheduled, current.id],
    );
    if (target === "published")
      await recordPublication(c, id, article.current_revision_id, current.id);
    await audit(c, current, id, article.current_revision_id, `state_${target}`, {
      from: article.state,
      scheduledAt: scheduled,
      qualityRunId,
    });
  });
}
export async function runDuePublications(db: Pool): Promise<number> {
  await transaction(db, reconcilePublicationQueue);
  const config = await transaction(db, (c) => operationsContext(c));
  let published = 0;
  for (let i = 0; i < config.settings.publicationBatchSize; i++) {
    const result = await transaction(db, async (c) => {
      const article = (
        await c.query<
          Row & { job_id: string; attempts: number; retry_baseline: number }
        >(`SELECT a.*,j.id AS job_id,j.attempts,j.retry_baseline FROM cms_articles a
        JOIN editorial_publication_jobs j ON j.article_id=a.id AND j.revision_id=a.current_revision_id AND j.scheduled_at=a.scheduled_at
        JOIN cms_users u ON u.id=a.scheduled_by AND u.active AND u.role IN ('superadministrador','administrador','editor')
        WHERE a.state='scheduled' AND a.scheduled_at<=now() AND j.state='pending' AND j.available_at<=now()
        ORDER BY j.available_at FOR UPDATE OF a,j SKIP LOCKED LIMIT 1`)
      ).rows[0];
      if (!article) return "idle";
      // Match the quality -> operations lock order used by manual publication.
      await c.query("SELECT pg_advisory_xact_lock(731903833)");
      const block = await publicationBlock(c, article.current_revision_id);
      if (block) return "blocked";
      const actor = await freshActor(c, {
        id: article.scheduled_by!,
        role: "editor",
        displayName: "",
      });
      const ctx = await operationsContext(c);
      const attempt = article.attempts + 1,
        started = performance.now();
      await c.query("SAVEPOINT publication");
      let outcome = "published",
        code: string | null = null;
      try {
        await publicationChecks(c, article);
        if (article.approved_revision_id !== article.current_revision_id)
          throw new CmsError(409, "VERIFICATION_REQUIRED", "La revisión no está aprobada.");
        const qualityRunId = await requireQualityApproval(c, article);
        await c.query(
          "UPDATE cms_articles SET state='published',published_revision_id=current_revision_id,published_at=now(),scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
          [article.id],
        );
        await recordPublication(
          c,
          article.id,
          article.current_revision_id,
          actor.id,
          article.job_id,
          article.scheduled_at,
        );
        await audit(c, actor, article.id, article.current_revision_id, "scheduled_published", {
          qualityRunId,
          jobId: article.job_id,
        });
        await c.query(
          "UPDATE editorial_publication_jobs SET state='completed',attempts=$2,last_error=NULL,finished_at=now() WHERE id=$1",
          [article.job_id, attempt],
        );
      } catch (error) {
        await c.query("ROLLBACK TO SAVEPOINT publication");
        code =
          error instanceof CmsError
            ? error.code
            : typeof error === "object" && error !== null && "code" in error
              ? String(error.code)
              : "WORKER_ERROR";
        const transient = ["40001", "40P01", "57014"].includes(code);
        const retry =
          transient && attempt - article.retry_baseline < ctx.settings.publicationMaxAttempts;
        outcome = transient
          ? "retryable_error"
          : error instanceof CmsError
            ? "quality_blocked"
            : "failed";
        await c.query(
          "UPDATE editorial_publication_jobs SET state=$2,attempts=$3,last_error=$4,available_at=now()+make_interval(secs=>$5),finished_at=CASE WHEN $2='failed' THEN now() ELSE NULL END WHERE id=$1",
          [
            article.job_id,
            retry ? "pending" : "failed",
            attempt,
            code,
            publicationBackoff(attempt - article.retry_baseline),
          ],
        );
        if (error instanceof CmsError) {
          await c.query(
            "UPDATE cms_articles SET state='requires_verification',approved_revision_id=NULL,scheduled_at=NULL,scheduled_by=NULL,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
            [article.id],
          );
          await audit(
            c,
            actor,
            article.id,
            article.current_revision_id,
            "scheduled_quality_blocked",
            { code, jobId: article.job_id },
          );
        }
      }
      await c.query("RELEASE SAVEPOINT publication");
      await c.query(
        "INSERT INTO editorial_publication_attempts(job_id,attempt,outcome,error_code,duration_ms) VALUES($1,$2,$3,$4,$5)",
        [article.job_id, attempt, outcome, code, Math.round(performance.now() - started)],
      );
      return outcome;
    });
    if (result === "idle" || result === "blocked") break;
    if (result === "published") published++;
  }
  return published;
}
export async function addReference(
  db: Pool,
  actor: Actor,
  kind: "tag" | "category" | "source" | "media",
  input: Record<string, unknown>,
): Promise<void> {
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    if (current.role === "colaborador") deny();
    let entityId: string;
    if (kind === "tag" || kind === "category") {
      if (!isReviewer(current.role)) deny();
      entityId = (
        await c.query<{ id: string }>(
          "INSERT INTO cms_terms(kind,name,slug) VALUES($1,$2,$3) RETURNING id",
          [kind, input["name"], input["slug"]],
        )
      ).rows[0]!.id;
    } else if (kind === "source") {
      if (input["verified"] && !isReviewer(current.role)) deny();
      entityId = (
        await c.query<{ id: string }>(
          "INSERT INTO cms_sources(title,url,license,verified,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",
          [input["title"], input["url"], input["license"], input["verified"] ?? false, current.id],
        )
      ).rows[0]!.id;
    } else {
      const mime = String(input["mimeType"]);
      if (
        ["video/youtube", "video/vimeo"].includes(mime) &&
        !embedSource(mime, String(input["url"]))
      )
        throw new CmsError(
          400,
          "VALIDATION",
          "Usa una URL de inserción autorizada de youtube-nocookie.com o player.vimeo.com, sin parámetros.",
        );
      const dimensions = mediaDimensionsSchema.parse({
        ...(input["width"] !== undefined ? { width: input["width"] } : {}),
        ...(input["height"] !== undefined ? { height: input["height"] } : {}),
        ...(input["responsiveVariants"] !== undefined
          ? { responsiveVariants: input["responsiveVariants"] }
          : {}),
      });
      if (
        String(input["mimeType"]).startsWith("video/") &&
        (dimensions.width || dimensions.responsiveVariants?.length)
      )
        throw new CmsError(400, "VALIDATION", "Las variantes responsivas son para imágenes.");
      entityId = (
        await c.query<{ id: string }>(
          "INSERT INTO cms_media(url,alt,license,attribution,mime_type,created_by,captions_url,width,height,responsive_variants) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",
          [
            input["url"],
            input["alt"],
            input["license"],
            input["attribution"],
            input["mimeType"],
            current.id,
            input["captionsUrl"] ?? null,
            dimensions.width ?? null,
            dimensions.height ?? null,
            JSON.stringify(dimensions.responsiveVariants ?? []),
          ],
        )
      ).rows[0]!.id;
    }
    await audit(c, current, null, null, `${kind}_created`, { entityId });
  });
}
export async function verifySource(
  db: Pool,
  actor: Actor,
  id: string,
  verified: boolean,
): Promise<void> {
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    if (!isReviewer(current.role)) deny();
    if (
      !(
        await c.query("UPDATE cms_sources SET verified=$2 WHERE id=$1 RETURNING id", [id, verified])
      ).rowCount
    )
      throw new CmsError(404, "NOT_FOUND", "Fuente no encontrada.");
    await audit(c, current, null, null, "source_verified", { sourceId: id, verified });
  });
}
export async function listUsers(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    if (!["superadministrador", "administrador"].includes(current.role)) deny();
    return (
      await c.query("SELECT id,email,display_name,role,active FROM cms_users ORDER BY display_name")
    ).rows;
  });
}
export async function createUser(
  db: Pool,
  actor: Actor,
  input: { email: string; name: string; password: string; role: Role },
) {
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    if (
      current.role !== "superadministrador" &&
      !(
        current.role === "administrador" &&
        ["editor", "redactor", "colaborador"].includes(input.role)
      )
    )
      deny();
    const hash = await hashPassword(input.password);
    const id = (
      await c.query<{ id: string }>(
        "INSERT INTO cms_users(email,display_name,role,password_hash) VALUES($1,$2,$3,$4) RETURNING id",
        [input.email.toLowerCase(), input.name, input.role, hash],
      )
    ).rows[0]!.id;
    await c.query("INSERT INTO cms_authors(user_id,name) VALUES($1,$2)", [id, input.name]);
    await audit(c, current, null, null, "user_created", { userId: id, role: input.role });
  });
}
export async function updateUser(db: Pool, actor: Actor, id: string, role: Role, active: boolean) {
  await transaction(db, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(731903827)");
    const current = await freshActor(c, actor);
    const target = (
      await c.query<{ role: Role }>("SELECT role FROM cms_users WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    if (!target) throw new CmsError(404, "NOT_FOUND", "Usuario no encontrado.");
    if (
      current.role !== "superadministrador" &&
      !(
        current.role === "administrador" &&
        !["superadministrador", "administrador"].includes(target.role) &&
        ["editor", "redactor", "colaborador"].includes(role)
      )
    )
      deny();
    if (target.role === "superadministrador" && (role !== "superadministrador" || !active)) {
      const count = await c.query(
        "SELECT id FROM cms_users WHERE role='superadministrador' AND active AND id<>$1",
        [id],
      );
      if (!count.rowCount)
        throw new CmsError(409, "LAST_ADMIN", "No puedes desactivar al último superadministrador.");
    }
    await c.query("UPDATE cms_users SET role=$2,active=$3 WHERE id=$1", [id, role, active]);
    await c.query("DELETE FROM cms_sessions WHERE user_id=$1", [id]);
    await audit(c, current, null, null, "user_access_updated", { userId: id, role, active });
  });
}

export async function updateAuthor(
  db: Pool,
  actor: Actor,
  id: string,
  name: string,
  bio: string,
): Promise<void> {
  await transaction(db, async (c) => {
    const current = await freshActor(c, actor);
    const author = (
      await c.query<{ user_id: string }>("SELECT user_id FROM cms_authors WHERE id=$1 FOR UPDATE", [
        id,
      ])
    ).rows[0];
    if (!author) throw new CmsError(404, "NOT_FOUND", "Autor no encontrado.");
    if (!isReviewer(current.role) && author.user_id !== current.id) deny();
    await c.query("UPDATE cms_authors SET name=$2,bio=$3 WHERE id=$1", [id, name, bio]);
    await audit(c, current, null, null, "author_updated", { authorId: id });
  });
}

export {
  freshActor as requireActiveActor,
  audit as recordCmsAudit,
  articleForUpdate as lockCmsArticle,
  insertRevision as insertCmsRevision,
};
