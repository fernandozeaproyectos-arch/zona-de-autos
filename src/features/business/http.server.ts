import { z } from "zod";
import type { Pool } from "pg";
import { CmsError, getCmsPool } from "../cms/database.server.ts";
import * as svc from "./service.server.ts";
const cookieName = "zona_insights";
function token(r: Request) {
  return r.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}
function cookie(t: string, r: Request, clear = false) {
  return `${cookieName}=${t}; Path=/api/insights; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 2592000}${new URL(r.url).protocol === "https:" || process.env["APP_ENV"] !== "development" ? "; Secure" : ""}`;
}
function json(value: unknown, status = 200, setCookie?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    Vary: "Cookie",
  };
  if (setCookie) headers["Set-Cookie"] = setCookie;
  if (status === 429) headers["Retry-After"] = "60";
  return new Response(JSON.stringify(value), { status, headers });
}
async function body(r: Request) {
  if (!r.headers.get("content-type")?.startsWith("application/json"))
    throw new CmsError(415, "CONTENT_TYPE", "Se requiere JSON.");
  const reader = r.body?.getReader();
  if (!reader) throw new CmsError(400, "VALIDATION", "Falta el contenido.");
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const p = await reader.read();
      if (p.done) break;
      size += p.value.length;
      if (size > 8192) {
        await reader.cancel();
        throw new CmsError(413, "TOO_LARGE", "Solicitud demasiado grande.");
      }
      text += decoder.decode(p.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch (e) {
    if (e instanceof CmsError) throw e;
    throw new CmsError(400, "VALIDATION", "JSON inválido.");
  } finally {
    reader.releaseLock();
  }
}
export async function handleBusinessRequest(
  r: Request,
  dbOverride?: Pool,
): Promise<Response | null> {
  const u = new URL(r.url),
    path = u.pathname;
  if (!path.startsWith("/api/business/") && !path.startsWith("/api/insights/")) return null;
  try {
    if (r.method === "GET" && path === "/api/business/config")
      return json(await svc.publicBusiness(dbOverride ?? getCmsPool()));
    if (r.method === "GET" && path === "/api/business/slots")
      return json({ placements: await svc.publicSlots(dbOverride ?? getCmsPool()) });
    if (r.method !== "POST") throw new CmsError(405, "METHOD", "Método no permitido.");
    if (r.headers.get("origin") !== u.origin || r.headers.get("sec-fetch-site") === "cross-site")
      throw new CmsError(403, "CSRF", "Origen no autorizado.");
    const data = await body(r),
      db = dbOverride ?? getCmsPool();
    if (path === "/api/insights/revoke") {
      z.object({}).strict().parse(data);
      return json(await svc.revoke(db, token(r)), 200, cookie("", r, true));
    }
    if (
      path.startsWith("/api/insights/") &&
      (r.headers.get("sec-gpc") === "1" || r.headers.get("dnt") === "1")
    )
      throw new CmsError(
        403,
        "PRIVACY_SIGNAL",
        "Respetamos la señal de privacidad del navegador; la medición está desactivada.",
      );
    if (path === "/api/insights/consent") {
      z.object({ consent: z.literal(true), version: z.literal(1) })
        .strict()
        .parse(data);
      const s = await svc.consent(db, token(r));
      return json({ csrf: s.csrf, expiresInDays: 30 }, 200, cookie(s.token, r));
    }
    if (path === "/api/insights/session") {
      z.object({}).strict().parse(data);
      return json({ csrf: (await svc.insightSession(db, token(r))).csrf });
    }
    if (path === "/api/insights/event") {
      const s = await svc.insightSession(db, token(r));
      if (r.headers.get("x-insights-csrf") !== s.csrf)
        throw new CmsError(403, "CSRF", "Permiso de medición inválido.");
      return json(await svc.recordEvent(db, s.hash, data));
    }
    if (path === "/api/business/lead") return json(await svc.receiveLead(db, data));
    if (path === "/api/business/erase") return json(await svc.eraseLead(db, data));
    throw new CmsError(404, "NOT_FOUND", "Recurso no encontrado.");
  } catch (e) {
    if (e instanceof CmsError) return json({ error: e.code, message: e.message }, e.status);
    if (e instanceof z.ZodError)
      return json(
        {
          error: "VALIDATION",
          message: "Revisa los campos, el aviso y el consentimiento explícito.",
        },
        400,
      );
    return json(
      {
        error: "UNAVAILABLE",
        message: "Servicio no disponible. No se pudo confirmar la operación.",
      },
      503,
    );
  }
}
