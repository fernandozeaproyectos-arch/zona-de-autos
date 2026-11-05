import type { PoolClient } from "pg";
import { CmsError } from "../cms/database.server.ts";
import { settingsSchema, inWindow, localClock, type Settings } from "./policy.ts";
export interface OperationsContext {
  settingsId: string;
  settings: Settings;
  paused: boolean;
  version: number;
  reason: string;
}
export async function operationsContext(c: PoolClient, write = false): Promise<OperationsContext> {
  const row = (
    await c.query(
      `SELECT r.paused,r.lock_version,r.reason,s.id::text,s.settings FROM editorial_ops_control r JOIN editorial_ops_settings s ON s.id=r.settings_id WHERE r.singleton ${write ? "FOR UPDATE OF r" : ""}`,
    )
  ).rows[0];
  return {
    settingsId: row.id,
    settings: settingsSchema.parse(row.settings),
    paused: row.paused,
    version: row.lock_version,
    reason: row.reason,
  };
}
export async function publicationBlock(c: PoolClient, revisionId: string) {
  const context = await operationsContext(c, true);
  if (context.paused) return "GLOBAL_PAUSE";
  if (!inWindow(new Date(), context.settings)) return "OUTSIDE_WINDOW";
  if (
    (await c.query("SELECT 1 FROM editorial_publications WHERE revision_id=$1", [revisionId]))
      .rowCount
  )
    return "PUBLICATION_DUPLICATE";
  const count = Number(
    (
      await c.query(
        "SELECT count(*) AS n FROM editorial_publications WHERE (published_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date",
        [context.settings.timezone],
      )
    ).rows[0].n,
  );
  return count >= context.settings.dailyPublicationLimit ? "DAILY_PUBLICATION_LIMIT" : null;
}
export async function requirePublicationCapacity(c: PoolClient, revisionId: string) {
  const reason = await publicationBlock(c, revisionId);
  if (reason)
    throw new CmsError(
      409,
      reason,
      (
        {
          GLOBAL_PAUSE: "Pausa global activa: la publicación está bloqueada sin perder la cola.",
          OUTSIDE_WINDOW: "Fuera del horario editorial configurado.",
          PUBLICATION_DUPLICATE: "Esta revisión ya tiene una publicación registrada.",
          DAILY_PUBLICATION_LIMIT: "Límite diario alcanzado; no es una cuota obligatoria.",
        } as Record<string, string>
      )[reason]!,
    );
}
export async function recordPublication(
  c: PoolClient,
  articleId: string,
  revisionId: string,
  actorId: string,
  jobId: string | null = null,
  scheduledAt: Date | null = null,
) {
  const ctx = await operationsContext(c, true);
  await c.query(
    "INSERT INTO editorial_publications(article_id,revision_id,actor_id,settings_id,operation_day,job_id,scheduled_at) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      articleId,
      revisionId,
      actorId,
      ctx.settingsId,
      localClock(new Date(), ctx.settings.timezone).day,
      jobId,
      scheduledAt,
    ],
  );
}
export async function beforeRssDispatch(
  c: PoolClient,
  jobId: string,
  attempt: number,
): Promise<boolean> {
  const ctx = await operationsContext(c, true);
  if (ctx.paused || !inWindow(new Date(), ctx.settings)) return false;
  const count = Number(
    (
      await c.query(
        "SELECT count(*) AS n FROM editorial_rss_dispatches WHERE (started_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date",
        [ctx.settings.timezone],
      )
    ).rows[0].n,
  );
  if (count >= ctx.settings.dailyRssAttempts) return false;
  await c.query(
    "INSERT INTO editorial_rss_dispatches(job_id,attempt,operation_day) VALUES($1,$2,$3)",
    [jobId, attempt, localClock(new Date(), ctx.settings.timezone).day],
  );
  return true;
}
export async function cancelPublicationJobs(c: PoolClient, id: string, reason: string) {
  await c.query(
    "UPDATE editorial_publication_jobs SET state='cancelled',last_error=$2,finished_at=now() WHERE article_id=$1 AND state IN ('pending','running')",
    [id, reason],
  );
}
export async function queuePublication(
  c: PoolClient,
  articleId: string,
  revisionId: string,
  scheduledAt: string,
  actorId: string,
) {
  if (
    (await c.query("SELECT 1 FROM editorial_publications WHERE revision_id=$1", [revisionId]))
      .rowCount
  )
    throw new CmsError(
      409,
      "PUBLICATION_DUPLICATE",
      "Esta revisión ya fue publicada; guarda una nueva edición.",
    );
  await c.query(
    "UPDATE editorial_publication_jobs SET state='cancelled',last_error='RESCHEDULED',finished_at=now() WHERE article_id=$1 AND state IN ('pending','running') AND (revision_id<>$2 OR scheduled_at<>$3::timestamptz)",
    [articleId, revisionId, scheduledAt],
  );
  await c.query(
    "INSERT INTO editorial_publication_jobs(article_id,revision_id,scheduled_at,scheduled_by,available_at) VALUES($1,$2,$3,$4,$3) ON CONFLICT(article_id,revision_id,scheduled_at) DO UPDATE SET state='pending',available_at=EXCLUDED.available_at,scheduled_by=EXCLUDED.scheduled_by,retry_baseline=editorial_publication_jobs.attempts,last_error=NULL,finished_at=NULL WHERE editorial_publication_jobs.state IN ('cancelled')",
    [articleId, revisionId, scheduledAt, actorId],
  );
}
export async function reconcilePublicationQueue(c: PoolClient) {
  await c.query(
    "UPDATE editorial_publication_jobs j SET state='cancelled',last_error='STALE_SCHEDULE',finished_at=now() FROM cms_articles a WHERE a.id=j.article_id AND j.state='pending' AND (a.state<>'scheduled' OR a.current_revision_id<>j.revision_id OR a.scheduled_at<>j.scheduled_at)",
  );
  await c.query(
    "INSERT INTO editorial_publication_jobs(article_id,revision_id,scheduled_at,scheduled_by,available_at) SELECT id,current_revision_id,scheduled_at,scheduled_by,scheduled_at FROM cms_articles WHERE state='scheduled' ON CONFLICT DO NOTHING",
  );
}
