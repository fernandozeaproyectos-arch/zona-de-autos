import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import { campaignSchema, eventSchema, leadSchema, settingsSchema } from "./model.ts";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const csrf = (token: string) => hash(`insights:${token}`);
async function actorCheck(c: PoolClient, actor: Actor, admin = false) {
  const a = await requireActiveActor(c, actor);
  if (admin ? !["superadministrador", "administrador"].includes(a.role) : !isReviewer(a.role))
    throw new CmsError(
      403,
      "FORBIDDEN",
      "No tienes permiso para consultar o gestionar esta información.",
    );
  return a;
}
export async function publicBusiness(db: Pool) {
  const c = (
    await db.query(
      "SELECT commercial_enabled,controller_name,privacy_contact,commercial_notice,retention_days,lock_version FROM business_control WHERE singleton",
    )
  ).rows[0];
  return {
    enabled: c.commercial_enabled,
    controller: c.controller_name,
    privacyContact: c.privacy_contact,
    notice: c.commercial_notice,
    retentionDays: c.retention_days,
    version: c.lock_version,
  };
}
export async function publicSlots(db: Pool) {
  return (
    await db.query(
      "SELECT DISTINCT ON(slot) id,slot,sponsor,title,body,url FROM business_campaigns WHERE state='active' AND starts_at<=now() AND ends_at>now() ORDER BY slot,starts_at DESC,id LIMIT 2",
    )
  ).rows as {
    id: string;
    slot: string;
    sponsor: string;
    title: string;
    body: string;
    url: string;
  }[];
}
export async function limit(db: Pool, scope: string, subject: string) {
  const result = await transaction(db, async (c) => {
    const cfg = (
      await c.query(
        "SELECT analytics_paused,daily_limit FROM business_control WHERE singleton FOR SHARE",
      )
    ).rows[0];
    if (cfg.analytics_paused && ["events", "consent"].includes(scope)) return "paused";
    const ops = (
      await c.query("SELECT paused FROM editorial_ops_control WHERE singleton FOR SHARE")
    ).rows[0];
    if (ops?.paused) return "paused";
    const add = async (key: string, period: string) =>
      (
        await c.query(
          "INSERT INTO business_limits(scope,bucket,used) VALUES($1,date_trunc($2,now()),1) ON CONFLICT(scope,bucket) DO UPDATE SET used=business_limits.used+1 RETURNING used",
          [key, period],
        )
      ).rows[0].used as number;
    if ((await add("global", "day")) > cfg.daily_limit) return "limit";
    if (
      (await add(`${scope}:${subject}`, "minute")) >
      (scope === "events" ? 60 : scope === "lead" ? 10 : 30)
    )
      return "limit";
    return "ok";
  });
  if (result !== "ok")
    throw new CmsError(
      result === "paused" ? 503 : 429,
      result === "paused" ? "PAUSED" : "RATE_LIMIT",
      result === "paused"
        ? "La recepción de datos está pausada."
        : "Se alcanzó el límite temporal. Intenta más tarde.",
    );
}
export async function consent(db: Pool, token?: string) {
  await limit(db, "consent", "global");
  if (
    token &&
    /^[a-f0-9]{64}$/.test(token) &&
    (
      await db.query("SELECT 1 FROM insights_visitors WHERE token_hash=$1 AND expires_at>now()", [
        hash(token),
      ])
    ).rowCount
  ) {
    // Renewal is an explicit opt-in; ordinary session reads never extend retention.
    await db.query(
      "UPDATE insights_visitors SET consented_at=now(),expires_at=now()+interval '30 days' WHERE token_hash=$1",
      [hash(token)],
    );
    return { token, csrf: csrf(token) };
  }
  const fresh = randomBytes(32).toString("hex");
  await db.query("INSERT INTO insights_visitors(token_hash,consent_version) VALUES($1,1)", [
    hash(fresh),
  ]);
  return { token: fresh, csrf: csrf(fresh) };
}
export async function insightSession(db: Pool, token?: string) {
  if (
    !token ||
    !/^[a-f0-9]{64}$/.test(token) ||
    !(
      await db.query("SELECT 1 FROM insights_visitors WHERE token_hash=$1 AND expires_at>now()", [
        hash(token),
      ])
    ).rowCount
  )
    throw new CmsError(
      401,
      "CONSENT_REQUIRED",
      "La medición no está autorizada o su permiso venció.",
    );
  return { hash: hash(token), csrf: csrf(token) };
}
export async function recordEvent(db: Pool, visitorHash: string, raw: unknown) {
  const v = eventSchema.parse(raw);
  await limit(db, "events", visitorHash);
  return transaction(db, async (c) => {
    if (
      !(
        await c.query(
          "SELECT 1 FROM insights_visitors WHERE token_hash=$1 AND expires_at>now() FOR SHARE",
          [visitorHash],
        )
      ).rowCount
    )
      throw new CmsError(401, "CONSENT_REQUIRED", "El permiso de medición ya no está vigente.");
    const r = await c.query(
      "INSERT INTO insights_events(id,visitor_hash,event,page) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
      [v.id, visitorHash, v.event, v.page],
    );
    return { recorded: !!r.rowCount };
  });
}
export async function revoke(db: Pool, token?: string) {
  if (token && /^[a-f0-9]{64}$/.test(token))
    await db.query("DELETE FROM insights_visitors WHERE token_hash=$1", [hash(token)]);
  return { revoked: true };
}
export async function receiveLead(db: Pool, raw: unknown) {
  const v = leadSchema.parse(raw);
  await limit(db, "lead", "global");
  return transaction(db, async (c) => {
    const cfg = (await c.query("SELECT * FROM business_control WHERE singleton FOR SHARE")).rows[0];
    if (!cfg.commercial_enabled)
      throw new CmsError(
        503,
        "COMMERCIAL_DISABLED",
        "Aún no recibimos consultas comerciales. No se guardaron tus datos.",
      );
    if (v.noticeVersion !== cfg.lock_version)
      throw new CmsError(
        409,
        "NOTICE_CHANGED",
        "El aviso cambió. Recarga y revisa el consentimiento antes de enviar.",
      );
    const fingerprint = hash(
      JSON.stringify({
        name: v.name,
        email: v.email,
        company: v.company,
        message: v.message,
        noticeVersion: v.noticeVersion,
      }),
    );
    const inserted = await c.query(
      "INSERT INTO business_leads(id,erasure_hash,payload_hash,name,email,company,message,notice_version,notice_snapshot,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+make_interval(days=>$10)) ON CONFLICT DO NOTHING RETURNING id",
      [
        v.requestId,
        hash(v.erasureToken),
        fingerprint,
        v.name,
        v.email,
        v.company,
        v.message,
        v.noticeVersion,
        JSON.stringify({
          controller: cfg.controller_name,
          contact: cfg.privacy_contact,
          notice: cfg.commercial_notice,
          retentionDays: cfg.retention_days,
        }),
        cfg.retention_days,
      ],
    );
    if (!inserted.rowCount) {
      const old = (
        await c.query("SELECT erasure_hash,payload_hash FROM business_leads WHERE id=$1", [
          v.requestId,
        ])
      ).rows[0];
      if (old.erasure_hash !== hash(v.erasureToken) || old.payload_hash !== fingerprint)
        throw new CmsError(
          409,
          "CONFLICT",
          "No se pudo confirmar este envío; inicia una consulta nueva.",
        );
    }
    return { received: true, requestId: v.requestId, deliveredToThirdParty: false };
  });
}
export async function eraseLead(db: Pool, raw: unknown) {
  const v = z
    .object({ requestId: z.string().uuid(), erasureToken: z.string().regex(/^[a-f0-9]{64}$/) })
    .strict()
    .parse(raw);
  await db.query("DELETE FROM business_leads WHERE id=$1 AND erasure_hash=$2", [
    v.requestId,
    hash(v.erasureToken),
  ]);
  return { erased: true };
}
export async function configure(db: Pool, actor: Actor, raw: unknown) {
  const v = settingsSchema.parse(raw);
  return transaction(db, async (c) => {
    const a = await actorCheck(c, actor, true);
    if (
      !(
        await c.query(
          "UPDATE business_control SET analytics_paused=$1,daily_limit=$2,commercial_enabled=$3,controller_name=$4,privacy_contact=$5,commercial_notice=$6,retention_days=$7,lock_version=lock_version+1 WHERE singleton AND lock_version=$8 RETURNING singleton",
          [
            v.analyticsPaused,
            v.dailyLimit,
            v.commercialEnabled,
            v.controllerName,
            v.privacyContact,
            v.commercialNotice,
            v.retentionDays,
            v.version,
          ],
        )
      ).rowCount
    )
      throw new CmsError(409, "CONFLICT", "La configuración cambió. Recarga.");
    await recordCmsAudit(c, a, null, null, "business_configured", {
      analyticsPaused: v.analyticsPaused,
      commercialEnabled: v.commercialEnabled,
      reason: v.reason,
    });
  });
}
export async function createCampaign(db: Pool, actor: Actor, raw: unknown) {
  const v = campaignSchema.parse(raw);
  return transaction(db, async (c) => {
    const a = await actorCheck(c, actor, true);
    const id = (
      await c.query(
        "INSERT INTO business_campaigns(slot,sponsor,title,body,url,starts_at,ends_at,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        [v.slot, v.sponsor, v.title, v.body, v.url, v.startsAt, v.endsAt, a.id],
      )
    ).rows[0].id;
    await recordCmsAudit(c, a, null, null, "campaign_created", { campaignId: id });
    return { id };
  });
}
export async function campaignState(db: Pool, actor: Actor, id: string, raw: unknown) {
  z.string().uuid().parse(id);
  const v = z
    .object({ state: z.enum(["active", "closed"]), reason: z.string().trim().min(10).max(500) })
    .strict()
    .parse(raw);
  return transaction(db, async (c) => {
    const a = await actorCheck(c, actor, true),
      old = (
        await c.query("SELECT state,ends_at FROM business_campaigns WHERE id=$1 FOR UPDATE", [id])
      ).rows[0];
    if (!old) throw new CmsError(404, "NOT_FOUND", "Campaña no encontrada.");
    if (v.state === "active" && (old.state !== "draft" || new Date(old.ends_at) <= new Date()))
      throw new CmsError(409, "CLOSED", "No se puede reactivar esta campaña. Crea una nueva.");
    await c.query("UPDATE business_campaigns SET state=$2 WHERE id=$1", [id, v.state]);
    await recordCmsAudit(c, a, null, null, `campaign_${v.state}`, {
      campaignId: id,
      reason: v.reason,
    });
  });
}
export async function board(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    const a = await actorCheck(c, actor),
      admin = ["superadministrador", "administrador"].includes(a.role);
    const control = (await c.query("SELECT * FROM business_control WHERE singleton")).rows[0];
    const daily = (
      await c.query(
        "SELECT to_char(date_trunc('day',occurred_at AT TIME ZONE 'UTC'),'YYYY-MM-DD') AS day,count(*) FILTER(WHERE event='page_view')::int AS views,count(*) FILTER(WHERE event<>'page_view')::int AS interactions,count(DISTINCT visitor_hash)::int AS sessions FROM insights_events WHERE occurred_at>=now()-interval '30 days' GROUP BY 1 ORDER BY 1 DESC",
      )
    ).rows;
    const events = (
      await c.query(
        "SELECT event,page,count(*)::int AS count FROM insights_events WHERE occurred_at>=now()-interval '30 days' GROUP BY event,page ORDER BY count(*) DESC,event,page",
      )
    ).rows;
    const campaigns = (
      await c.query(
        "SELECT id,slot,sponsor,title,state,starts_at,ends_at FROM business_campaigns ORDER BY created_at DESC LIMIT 100",
      )
    ).rows;
    const leads = admin
      ? (
          await c.query(
            "SELECT id,name,email,company,message,consented_at,expires_at,notice_version FROM business_leads WHERE expires_at>now() ORDER BY consented_at DESC LIMIT 50",
          )
        ).rows
      : [];
    return {
      control,
      daily,
      events,
      campaigns,
      leads,
      canManage: admin,
      revenue: null,
      paymentProvider: "not_configured",
      analyticsProvider: "first_party",
      thirdPartySharing: false,
    };
  });
}
export async function deleteLeadByAdmin(db: Pool, actor: Actor, id: string, reason: string) {
  z.string().uuid().parse(id);
  z.string().trim().min(10).max(500).parse(reason);
  return transaction(db, async (c) => {
    const a = await actorCheck(c, actor, true);
    await c.query("DELETE FROM business_leads WHERE id=$1", [id]);
    await recordCmsAudit(c, a, null, null, "commercial_lead_erased", { requestId: id, reason });
  });
}
export async function cleanupBusiness(db: Pool) {
  return transaction(db, async (c) => {
    const events = await c.query(
        "DELETE FROM insights_events WHERE occurred_at<now()-interval '30 days'",
      ),
      sessions = await c.query("DELETE FROM insights_visitors WHERE expires_at<=now()"),
      leads = await c.query("DELETE FROM business_leads WHERE expires_at<=now()"),
      limits = await c.query("DELETE FROM business_limits WHERE bucket<now()-interval '2 days'");
    return {
      events: events.rowCount,
      sessions: sessions.rowCount,
      leads: leads.rowCount,
      counters: limits.rowCount,
    };
  });
}
