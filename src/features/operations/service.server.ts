import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit, lockCmsArticle } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import { requireQualityApproval } from "../quality/service.server.ts";
import { operationsContext, queuePublication } from "./guard.server.ts";
import { settingsSchema, localClock } from "./policy.ts";
const reason = z.string().trim().min(10).max(1000);
export async function operationsActor(c: PoolClient, actor: Actor, admin = false) {
  const current = await requireActiveActor(c, actor);
  if (
    admin
      ? !["superadministrador", "administrador"].includes(current.role)
      : !isReviewer(current.role)
  )
    throw new CmsError(403, "FORBIDDEN", "No tienes permiso para operar el motor.");
  return current;
}
export async function updateOperations(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      version: z.number().int().positive(),
      paused: z.boolean(),
      reason,
      settings: settingsSchema,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const current = await operationsActor(c, actor, true);
    const ctx = await operationsContext(c, true);
    if (ctx.version !== data.version)
      throw new CmsError(409, "CONFLICT", "La configuración cambió; recarga antes de guardar.");
    const id = (
      await c.query(
        "INSERT INTO editorial_ops_settings(settings,actor_id,reason) VALUES($1,$2,$3) RETURNING id",
        [JSON.stringify(data.settings), current.id, data.reason],
      )
    ).rows[0].id;
    await c.query(
      "UPDATE editorial_ops_control SET settings_id=$1,paused=$2,reason=$3,actor_id=$4,lock_version=lock_version+1,updated_at=now() WHERE singleton",
      [id, data.paused, data.reason, current.id],
    );
    await recordCmsAudit(
      c,
      current,
      null,
      null,
      data.paused ? "operations_paused" : "operations_configured",
      {
        settingsId: String(id),
        previousSettingsId: ctx.settingsId,
        paused: data.paused,
        reason: data.reason,
      },
    );
  });
}
export async function reschedule(db: Pool, actor: Actor, id: string, input: unknown) {
  const data = z
    .object({ version: z.number().int().positive(), scheduledAt: z.string().datetime(), reason })
    .strict()
    .parse(input);
  if (Date.parse(data.scheduledAt) <= Date.now())
    throw new CmsError(400, "VALIDATION", "La fecha debe estar en el futuro.");
  return transaction(db, async (c) => {
    const current = await operationsActor(c, actor, true);
    const article = await lockCmsArticle(c, current, id, data.version);
    if (
      !["approved", "scheduled"].includes(article.state) ||
      article.approved_revision_id !== article.current_revision_id
    )
      throw new CmsError(409, "VERIFICATION_REQUIRED", "La revisión debe conservar su aprobación.");
    const qualityRunId = await requireQualityApproval(c, article);
    await queuePublication(c, id, article.current_revision_id, data.scheduledAt, current.id);
    await c.query(
      "UPDATE cms_articles SET state='scheduled',scheduled_at=$2,scheduled_by=$3,lock_version=lock_version+1,updated_at=now() WHERE id=$1",
      [id, data.scheduledAt, current.id],
    );
    await recordCmsAudit(c, current, id, article.current_revision_id, "operations_rescheduled", {
      scheduledAt: data.scheduledAt,
      reason: data.reason,
      qualityRunId,
    });
  });
}
export async function retryPublication(db: Pool, actor: Actor, id: string, input: unknown) {
  const data = z.object({ reason }).strict().parse(input);
  return transaction(db, async (c) => {
    const current = await operationsActor(c, actor, true);
    const j = (
      await c.query(
        `SELECT j.* FROM editorial_publication_jobs j JOIN cms_articles a ON a.id=j.article_id WHERE j.id=$1 AND a.state='scheduled' AND a.current_revision_id=j.revision_id AND a.scheduled_at=j.scheduled_at FOR UPDATE OF a,j`,
        [id],
      )
    ).rows[0];
    if (!j || j.state !== "failed" || !["40001", "40P01", "57014"].includes(j.last_error))
      throw new CmsError(
        409,
        "NOT_RETRYABLE",
        "Solo pueden reintentarse fallos transitorios con programación vigente. Los fallos de calidad requieren revisión editorial.",
      );
    await c.query(
      "UPDATE editorial_publication_jobs SET state='pending',retry_baseline=attempts,available_at=now(),finished_at=NULL,last_error=NULL WHERE id=$1",
      [id],
    );
    await recordCmsAudit(c, current, j.article_id, j.revision_id, "operations_job_retried", {
      jobId: id,
      reason: data.reason,
    });
  });
}
export async function acknowledgeAlert(db: Pool, actor: Actor, id: string, input: unknown) {
  const data = z.object({ version: z.number().int().positive(), reason }).strict().parse(input);
  return transaction(db, async (c) => {
    const current = await operationsActor(c, actor, true);
    const updated = await c.query(
      "UPDATE editorial_ops_alerts SET state='acknowledged',acknowledged_by=$2,acknowledged_at=now(),lock_version=lock_version+1 WHERE id=$1 AND lock_version=$3 AND state='open' RETURNING id",
      [id, current.id, data.version],
    );
    if (!updated.rowCount)
      throw new CmsError(409, "CONFLICT", "La alerta cambió o ya no está abierta.");
    await c.query(
      "INSERT INTO editorial_ops_alert_events(alert_id,kind,actor_id,details) VALUES($1,'acknowledged',$2,$3)",
      [id, current.id, JSON.stringify({ reason: data.reason })],
    );
  });
}
export async function operationsDashboard(db: Pool, actor: Actor, from?: string) {
  const day = from
    ? z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(
          (v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v,
        )
        .parse(from)
    : undefined;
  return transaction(db, async (c) => {
    await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await operationsActor(c, actor);
    return dashboardSnapshot(c, day);
  });
}
async function dashboardSnapshot(c: PoolClient, from?: string) {
  const ctx = await operationsContext(c),
    tz = ctx.settings.timezone,
    day = from ?? localClock(new Date(), tz).day;
  const metrics = (
    await c.query(
      `SELECT
 (SELECT count(*) FROM rss_feeds WHERE state='active' AND authorized)::int AS active_feeds,
 (SELECT count(*) FROM rss_items)::int AS detected,
 (SELECT count(DISTINCT event_id) FROM editorial_event_members)::int AS grouped,
 (SELECT count(*) FROM editorial_events e WHERE coalesce(e.manual_decision,(SELECT result->>'decision' FROM editorial_event_scores s WHERE s.event_id=e.id ORDER BY s.id DESC LIMIT 1))='discarded')::int AS discarded,
 (SELECT count(*) FROM cms_articles WHERE state='draft')::int AS drafts,
 (SELECT count(*) FROM cms_articles WHERE state='requires_verification')::int AS requires_verification,
 (SELECT count(*) FROM cms_articles WHERE state='approved')::int AS approved,
 (SELECT count(*) FROM cms_articles WHERE state='scheduled')::int AS scheduled,
 (SELECT count(*) FROM cms_articles WHERE published_revision_id IS NOT NULL)::int AS published,
 (SELECT count(*) FROM editorial_publications WHERE (published_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date)::int AS published_today,
 (SELECT count(*) FROM rss_jobs WHERE state='failed')::int AS rss_failures,
 (SELECT count(*) FROM editorial_publication_jobs WHERE state='failed')::int AS publication_failures,
 (SELECT count(*) FROM editorial_ops_worker_runs WHERE state='failed')::int AS worker_failures,
 (SELECT avg(duration_ms)::float FROM rss_runs) AS rss_latency_ms,
 (SELECT percentile_cont(0.95) WITHIN GROUP(ORDER BY duration_ms) FROM rss_runs) AS rss_p95_ms,
 (SELECT avg(extract(epoch FROM published_at-scheduled_at)*1000)::float FROM editorial_publications WHERE scheduled_at IS NOT NULL) AS publication_delay_ms,
 (SELECT avg(latency_ms)::float FROM editorial_ai_usage) AS ai_latency_ms,
 (SELECT count(*)::int FROM editorial_ai_usage) AS ai_receipts,
 (SELECT coalesce(sum(input_tokens+output_tokens),0)::float FROM editorial_ai_usage) AS ai_tokens,
 (SELECT coalesce(sum(cost_micros),0)::float FROM editorial_ai_usage WHERE (occurred_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date) AS ai_cost_today_micros,
 (SELECT coalesce(sum(estimated_micros),0)::float FROM editorial_budget_reservations WHERE state='reserved' AND expires_at>now()) AS ai_reserved_micros`,
      [tz],
    )
  ).rows[0];
  const jobs = (
    await c.query(
      "SELECT j.*,r.document->>'title' AS title,u.active AS actor_active,u.role AS actor_role FROM editorial_publication_jobs j JOIN cms_revisions r ON r.id=j.revision_id JOIN cms_users u ON u.id=j.scheduled_by ORDER BY j.queued_at DESC LIMIT 100",
    )
  ).rows;
  const calendar = (
    await c.query(
      `SELECT a.id,a.lock_version,a.scheduled_at,a.state,r.document->>'title' AS title FROM cms_articles a JOIN cms_revisions r ON r.id=a.current_revision_id WHERE a.state='scheduled' AND (a.scheduled_at AT TIME ZONE $1)::date >= $2::date AND (a.scheduled_at AT TIME ZONE $1)::date < $2::date+31 ORDER BY a.scheduled_at LIMIT 1000`,
      [tz, day],
    )
  ).rows;
  const history = (
    await c.query(
      "SELECT p.*,r.document->>'title' AS title FROM editorial_publications p JOIN cms_revisions r ON r.id=p.revision_id WHERE (p.published_at AT TIME ZONE $1)::date >= $2::date AND (p.published_at AT TIME ZONE $1)::date < $2::date+31 ORDER BY p.published_at LIMIT 1000",
      [tz, day],
    )
  ).rows;
  const alerts = (
    await c.query(
      "SELECT * FROM editorial_ops_alerts WHERE state<>'resolved' ORDER BY CASE severity WHEN 'error' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,last_seen_at DESC LIMIT 100",
    )
  ).rows;
  const workers = (
    await c.query("SELECT * FROM editorial_ops_worker_runs ORDER BY started_at DESC LIMIT 20")
  ).rows;
  return {
    context: ctx,
    asOf: new Date().toISOString(),
    calendarFrom: day,
    calendar,
    history,
    jobs,
    alerts,
    workers,
    metrics: {
      ...metrics,
      aiCostPerPublishedNoteMicros: metrics.published_today
        ? metrics.ai_cost_today_micros / metrics.published_today
        : null,
      totalCostPerNote: null,
      infrastructureCost: null,
    },
    integration: {
      aiProvider: "not_configured",
      externalAlerts: "not_configured",
      cron: "external_scheduler_required",
    },
  };
}
type Alert = {
  key: string;
  event: string;
  severity: "info" | "warning" | "error";
  message: string;
  data: Record<string, unknown>;
};
export async function refreshOperationsAlerts(db: Pool, actor?: Actor) {
  return transaction(db, async (c) => {
    if (actor) await operationsActor(c, actor, true);
    await c.query("SELECT pg_advisory_xact_lock(731903836)");
    const ctx = await operationsContext(c),
      active: Alert[] = [];
    if (ctx.paused)
      active.push({
        key: "global-pause",
        event: String(ctx.version),
        severity: "warning",
        message: "Motor en pausa global. La cola se conserva.",
        data: { reason: ctx.reason },
      });
    const feeds = (
      await c.query(
        "SELECT id,medium,consecutive_errors,last_error_code,last_checked_at,coalesce(last_success_at,created_at) AS success_at FROM rss_feeds WHERE state='active' AND authorized",
      )
    ).rows;
    for (const f of feeds) {
      if (f.consecutive_errors >= ctx.settings.feedErrorAlertAfter)
        active.push({
          key: `feed-error:${f.id}`,
          event: String(f.last_checked_at?.toISOString()),
          severity: "error",
          message: `Errores de lectura: ${f.medium}`,
          data: { feedId: f.id, code: f.last_error_code, consecutiveErrors: f.consecutive_errors },
        });
      if (Date.now() - new Date(f.success_at).getTime() > ctx.settings.staleFeedHours * 3600000)
        active.push({
          key: `feed-stale:${f.id}`,
          event: new Date(f.success_at).toISOString(),
          severity: "warning",
          message: `Fuente sin lectura exitosa reciente: ${f.medium}`,
          data: { feedId: f.id },
        });
    }
    for (const j of (
      await c.query("SELECT id,last_error FROM editorial_publication_jobs WHERE state='failed'")
    ).rows)
      active.push({
        key: `publication:${j.id}`,
        event: j.last_error ?? "FAILED",
        severity: "error",
        message: "Publicación fallida; revisar antes de reintentar.",
        data: { jobId: j.id, code: j.last_error },
      });
    const last = (
      await c.query(
        "SELECT * FROM editorial_ops_worker_runs WHERE state<>'busy' ORDER BY started_at DESC LIMIT 1",
      )
    ).rows[0];
    if (!last)
      active.push({
        key: "worker-never",
        event: "never",
        severity: "info",
        message:
          "El ciclo operativo aún no se ha ejecutado; configura cron o un proceso supervisado.",
        data: {},
      });
    else if (
      Date.now() - new Date(last.finished_at ?? last.started_at).getTime() >
      ctx.settings.pollIntervalSeconds * 3000
    )
      active.push({
        key: "worker-stale",
        event: last.id,
        severity: "error",
        message: "No hay señal reciente del ciclo operativo.",
        data: { lastRun: last.id },
      });
    if (last?.state === "failed")
      active.push({
        key: "worker-failed",
        event: last.id,
        severity: "error",
        message: "Falló el último ciclo operativo.",
        data: { code: last.error_code },
      });
    const usage = (
      await c.query(
        "SELECT coalesce(sum(cost_micros),0)::float AS cost FROM editorial_ai_usage WHERE (occurred_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date",
        [ctx.settings.timezone],
      )
    ).rows[0].cost;
    const reserved = Number(
      (
        await c.query(
          "SELECT coalesce(sum(estimated_micros),0) AS n FROM editorial_budget_reservations WHERE state='reserved' AND expires_at>now()",
        )
      ).rows[0].n,
    );
    const exposure = usage + reserved;
    if (exposure > 0 && exposure >= ctx.settings.dailyBudgetMicros * 0.8)
      active.push({
        key: "budget",
        event:
          localClock(new Date(), ctx.settings.timezone).day +
          ":" +
          (exposure >= ctx.settings.dailyBudgetMicros ? "limit" : "warning"),
        severity: exposure >= ctx.settings.dailyBudgetMicros ? "error" : "warning",
        message: "Consumo IA y reservas próximos al límite o por encima del presupuesto diario.",
        data: {
          costMicros: usage,
          reservedMicros: reserved,
          limitMicros: ctx.settings.dailyBudgetMicros,
        },
      });
    const count = Number(
      (
        await c.query(
          "SELECT count(*) AS n FROM editorial_publications WHERE (published_at AT TIME ZONE $1)::date=(now() AT TIME ZONE $1)::date",
          [ctx.settings.timezone],
        )
      ).rows[0].n,
    );
    if (count >= ctx.settings.dailyPublicationLimit)
      active.push({
        key: "publication-limit",
        event:
          localClock(new Date(), ctx.settings.timezone).day +
          ":" +
          ctx.settings.dailyPublicationLimit,
        severity: "warning",
        message: "Límite diario de publicación alcanzado; los pendientes se conservan.",
        data: { published: count, limit: ctx.settings.dailyPublicationLimit },
      });
    const existing = (await c.query("SELECT * FROM editorial_ops_alerts FOR UPDATE")).rows;
    for (const alert of active) {
      const old = existing.find((r) => r.alert_key === alert.key);
      if (!old) {
        const id = (
          await c.query(
            "INSERT INTO editorial_ops_alerts(alert_key,event_key,severity,message,data,state) VALUES($1,$2,$3,$4,$5,'open') RETURNING id",
            [alert.key, alert.event, alert.severity, alert.message, JSON.stringify(alert.data)],
          )
        ).rows[0].id;
        await c.query(
          "INSERT INTO editorial_ops_alert_events(alert_id,kind,details) VALUES($1,'opened',$2)",
          [id, JSON.stringify(alert.data)],
        );
      } else {
        const reopen = old.state === "resolved" || old.event_key !== alert.event;
        await c.query(
          "UPDATE editorial_ops_alerts SET event_key=$2,severity=$3,message=$4,data=$5,last_seen_at=now(),state=CASE WHEN $6 THEN 'open' ELSE state END,occurrences=occurrences+CASE WHEN $6 THEN 1 ELSE 0 END,lock_version=lock_version+CASE WHEN $6 THEN 1 ELSE 0 END,acknowledged_by=CASE WHEN $6 THEN NULL ELSE acknowledged_by END,acknowledged_at=CASE WHEN $6 THEN NULL ELSE acknowledged_at END WHERE id=$1",
          [old.id, alert.event, alert.severity, alert.message, JSON.stringify(alert.data), reopen],
        );
        if (reopen)
          await c.query(
            "INSERT INTO editorial_ops_alert_events(alert_id,kind,details) VALUES($1,'reopened',$2)",
            [old.id, JSON.stringify(alert.data)],
          );
      }
    }
    for (const old of existing)
      if (old.state !== "resolved" && !active.some((a) => a.key === old.alert_key)) {
        await c.query(
          "UPDATE editorial_ops_alerts SET state='resolved',lock_version=lock_version+1,last_seen_at=now() WHERE id=$1",
          [old.id],
        );
        await c.query(
          "INSERT INTO editorial_ops_alert_events(alert_id,kind,details) VALUES($1,'resolved','{}')",
          [old.id],
        );
      }
    return { active: active.length };
  });
}
