import { z } from "zod";
import { CmsError, getCmsPool, type transaction } from "../cms/database.server.ts";
import { advise, resolveFavorites } from "./advisor.server.ts";
import {
  digest,
  csrfFor,
  visitor,
  vote,
  listPolls,
  consume,
  subscribeNewsletter,
} from "./service.server.ts";
const name = "zona_community";
const tokenFor = (r: Request) =>
  r.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`))
    ?.slice(name.length + 1);
function cookie(token: string, r: Request, clear = false) {
  return `${name}=${token}; Path=/api/community; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 30 * 86400}${new URL(r.url).protocol === "https:" || process.env["APP_ENV"] !== "development" ? "; Secure" : ""}`;
}
function json(data: unknown, status = 200, setCookie?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    Vary: "Cookie",
  };
  if (setCookie) headers["Set-Cookie"] = setCookie;
  if (status === 429) headers["Retry-After"] = "60";
  return new Response(JSON.stringify(data), { status, headers });
}
async function body(r: Request) {
  if (!r.headers.get("content-type")?.startsWith("application/json"))
    throw new CmsError(415, "CONTENT_TYPE", "Se requiere JSON.");
  const reader = r.body?.getReader();
  if (!reader) throw new CmsError(400, "VALIDATION", "Falta contenido.");
  let text = "",
    size = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 4096) {
        await reader.cancel();
        throw new CmsError(413, "TOO_LARGE", "Solicitud demasiado grande.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } catch (e) {
    if (e instanceof CmsError) throw e;
    throw new CmsError(400, "VALIDATION", "JSON inválido.");
  } finally {
    reader.releaseLock();
  }
}
export async function handleCommunityRequest(
  r: Request,
  dbOverride?: Parameters<typeof transaction>[0],
): Promise<Response | null> {
  const url = new URL(r.url);
  if (!url.pathname.startsWith("/api/community/")) return null;
  const path = url.pathname.slice("/api/community".length);
  try {
    if (r.method === "GET" && path === "/polls")
      return json({ polls: await listPolls(dbOverride ?? getCmsPool()) });
    if (r.method !== "POST") throw new CmsError(405, "METHOD", "Método no permitido.");
    if (r.headers.get("origin") !== url.origin || r.headers.get("sec-fetch-site") === "cross-site")
      throw new CmsError(403, "CSRF", "Origen no autorizado.");
    const data = await body(r);
    // Missing newsletter provider fails before collecting or storing any email.
    if (path === "/newsletter") return json(await subscribeNewsletter(data));
    const db = dbOverride ?? getCmsPool();
    if (path === "/session") {
      z.object({ consent: z.literal(true) })
        .strict()
        .parse(data);
      const s = await visitor(db, tokenFor(r), true);
      return json({ csrf: csrfFor(s.token), expiresInDays: 30 }, 200, cookie(s.token, r));
    }
    if (path === "/forget") {
      // Erasure is always available, including expired sessions and global pause.
      // Exact Origin + SameSite HttpOnly cookie authenticate this destructive-to-self action.
      z.object({}).strict().parse(data);
      const token = tokenFor(r);
      if (token && /^[a-f0-9]{64}$/.test(token))
        await db.query("DELETE FROM community_sessions WHERE token_hash=$1", [digest(token)]);
      return json({ forgotten: true }, 200, cookie("", r, true));
    }
    const s = await visitor(db, tokenFor(r));
    if (r.headers.get("x-community-csrf") !== csrfFor(s.token))
      throw new CmsError(403, "CSRF", "Sesión de interacción no válida.");
    if (path === "/advisor") return json(await advise(db, s.hash, data));
    if (path === "/vote") return json(await vote(db, s.hash, data));
    if (path === "/favorites") {
      await consume(db, s.hash, "favorites");
      return json(await resolveFavorites(db, data));
    }
    throw new CmsError(404, "NOT_FOUND", "Recurso no encontrado.");
  } catch (e) {
    if (e instanceof CmsError) return json({ error: e.code, message: e.message }, e.status);
    if (e instanceof z.ZodError)
      return json({ error: "VALIDATION", message: e.issues.map((i) => i.message).join(" ") }, 400);
    return json(
      {
        error: "UNAVAILABLE",
        message: "La interacción no está disponible. No se ha confirmado la operación.",
      },
      503,
    );
  }
}
