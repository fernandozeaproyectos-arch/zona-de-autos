import * as business from "../business/service.server.ts";
import * as community from "../community/service.server.ts";
import { variantSchema, mediaDimensionsSchema } from "../seo/media.ts";
import * as vehicles from "../vehicles/service.server.ts";
import * as operations from "../operations/service.server.ts";
import * as rss from "../rss/registry.server.ts";
import * as events from "../events/service.server.ts";
import * as facts from "../facts/service.server.ts";
import * as glossary from "../glossary/service.server.ts";
import * as quality from "../quality/service.server.ts";
import { homepageAdmin, saveHomepageModule } from "../magazine/homepage-admin.server.ts";
import { moduleIds } from "../magazine/model.ts";
import { createLogger } from "../../infrastructure/logger.ts";
import { z } from "zod";
import { actorForSession, login, logout } from "./auth.server.ts";
import { CmsError, getCmsPool } from "./database.server.ts";
import { roles, states } from "./model.ts";
import * as cms from "./service.server.ts";

const log = createLogger((line) => console.error(line));
const cookieName = "zona_cms_session";
const uuid = z.string().uuid();
const label = z.string().trim().min(1).max(200);
const httpsUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  })
  .transform((value) => new URL(value).href);
const referenceSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        kind: z.literal("tag"),
        name: label,
        slug: z
          .string()
          .max(180)
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      })
      .strict(),
    z
      .object({
        kind: z.literal("category"),
        name: label,
        slug: z
          .string()
          .max(180)
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      })
      .strict(),
    z
      .object({
        kind: z.literal("source"),
        title: label,
        url: httpsUrl,
        license: label,
        verified: z.boolean(),
      })
      .strict(),
    z
      .object({
        kind: z.literal("media"),
        url: httpsUrl,
        alt: label,
        license: label,
        attribution: label,
        mimeType: z.enum([
          "image/jpeg",
          "image/png",
          "image/webp",
          "video/mp4",
          "video/webm",
          "video/youtube",
          "video/vimeo",
        ]),
        captionsUrl: httpsUrl.optional(),
        width: z.number().int().positive().max(16000).optional(),
        height: z.number().int().positive().max(16000).optional(),
        responsiveVariants: z.array(variantSchema).max(8).optional(),
      })
      .strict(),
  ])
  .superRefine((value, context) => {
    if (value.kind === "media") {
      const result = mediaDimensionsSchema.safeParse(value);
      if (!result.success)
        for (const issue of result.error.issues)
          context.addIssue({ code: z.ZodIssueCode.custom, message: issue.message });
    }
    if (value.kind === "media" && value.mimeType.startsWith("video/") && !value.captionsUrl)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El video requiere subtítulos VTT.",
      });
  });
function token(request: Request): string | undefined {
  return request.headers
    .get("cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}
function sessionCookie(value: string, request: Request, clear = false) {
  const secure =
    new URL(request.url).protocol === "https:" || process.env["APP_ENV"] !== "development";
  return `${cookieName}=${value}; Path=/api/cms; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 28800}${secure ? "; Secure" : ""}`;
}
function json(value: unknown, status = 200, cookie?: string): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
    Vary: "Cookie",
    "X-Robots-Tag": "noindex, nofollow",
  };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(value), { status, headers });
}
async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new CmsError(415, "CONTENT_TYPE", "Se requiere JSON.");
  if (Number(request.headers.get("content-length") ?? 0) > 1500000)
    throw new CmsError(413, "TOO_LARGE", "Contenido demasiado grande.");
  const reader = request.body?.getReader();
  if (!reader) throw new CmsError(400, "VALIDATION", "Falta el contenido.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 1500000) {
        await reader.cancel();
        throw new CmsError(413, "TOO_LARGE", "Contenido demasiado grande.");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new CmsError(400, "VALIDATION", "JSON inválido.");
  }
}
export async function handleCmsRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/cms" && !url.pathname.startsWith("/api/cms/")) return null;
  try {
    if (!["GET", "POST"].includes(request.method))
      throw new CmsError(405, "METHOD", "Método no permitido.");
    if (request.method === "POST") {
      if (
        request.headers.get("origin") !== url.origin ||
        request.headers.get("sec-fetch-site") === "cross-site"
      )
        throw new CmsError(403, "CSRF", "Origen de solicitud no autorizado.");
    }
    const db = getCmsPool();
    const path = url.pathname.slice("/api/cms".length);
    if (path === "/login" && request.method === "POST") {
      const data = z
        .object({ email: z.string().email().max(254), password: z.string().min(1).max(128) })
        .strict()
        .parse(await readJson(request));
      const result = await login(db, data.email, data.password);
      return json({ actor: result.actor }, 200, sessionCookie(result.token, request));
    }
    const actor = await actorForSession(db, token(request));
    if (path === "/session" && request.method === "GET") return json({ actor });
    if (path === "/logout" && request.method === "POST") {
      await logout(db, token(request)!);
      return json({ ok: true }, 200, sessionCookie("", request, true));
    }
    if (path === "/business" && request.method === "GET")
      return json(await business.board(db, actor));
    if (path === "/business" && request.method === "POST") {
      await business.configure(db, actor, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/business/campaigns" && request.method === "POST")
      return json(await business.createCampaign(db, actor, await readJson(request)), 201);
    const campaignPath = path.match(/^\/business\/campaigns\/([a-f0-9-]+)$/);
    if (campaignPath && request.method === "POST") {
      await business.campaignState(db, actor, uuid.parse(campaignPath[1]), await readJson(request));
      return json({ ok: true });
    }
    const leadPath = path.match(/^\/business\/leads\/([a-f0-9-]+)\/erase$/);
    if (leadPath && request.method === "POST") {
      const data = z
        .object({ reason: z.string().trim().min(10).max(500) })
        .strict()
        .parse(await readJson(request));
      await business.deleteLeadByAdmin(db, actor, uuid.parse(leadPath[1]), data.reason);
      return json({ ok: true });
    }
    if (path === "/community" && request.method === "GET")
      return json(await community.communityBoard(db, actor));
    if (path === "/community" && request.method === "POST") {
      await community.configureCommunity(db, actor, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/community/polls" && request.method === "POST")
      return json(await community.createPoll(db, actor, await readJson(request)), 201);
    const pollPath = path.match(/^\/community\/polls\/([a-f0-9-]+)$/);
    if (pollPath && request.method === "POST") {
      await community.setPollState(db, actor, uuid.parse(pollPath[1]), await readJson(request));
      return json({ ok: true });
    }
    if (path === "/vehicles" && request.method === "GET")
      return json(await vehicles.vehicleBoard(db, actor));
    if (path === "/vehicles" && request.method === "POST")
      return json(await vehicles.saveVehicle(db, actor, await readJson(request)));
    if (path === "/vehicles/sources" && request.method === "POST")
      return json(await vehicles.saveVehicleSource(db, actor, await readJson(request)));
    const vehiclePath = path.match(/^\/vehicles\/([a-f0-9-]+)(?:\/(review))?$/);
    if (vehiclePath) {
      const id = uuid.parse(vehiclePath[1]);
      if (request.method === "GET" && !vehiclePath[2])
        return json(await vehicles.vehicleDetail(db, actor, id));
      if (request.method === "POST" && vehiclePath[2] === "review") {
        await vehicles.reviewVehicle(db, actor, id, await readJson(request));
        return json({ ok: true });
      }
    }
    if (path === "/operations" && request.method === "GET")
      return json(
        await operations.operationsDashboard(db, actor, url.searchParams.get("from") ?? undefined),
      );
    if (path === "/operations" && request.method === "POST") {
      await operations.updateOperations(db, actor, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/operations/refresh" && request.method === "POST")
      return json(await operations.refreshOperationsAlerts(db, actor));
    const opsAction = path.match(/^\/operations\/(calendar|jobs|alerts)\/([a-f0-9-]+)$/);
    if (opsAction && request.method === "POST") {
      const id = uuid.parse(opsAction[2]),
        data = await readJson(request);
      if (opsAction[1] === "calendar") await operations.reschedule(db, actor, id, data);
      else if (opsAction[1] === "jobs") await operations.retryPublication(db, actor, id, data);
      else await operations.acknowledgeAlert(db, actor, id, data);
      return json({ ok: true });
    }
    if (path === "/glossary" && request.method === "GET")
      return json(
        await glossary.glossaryCatalog(db, actor, {
          q: url.searchParams.get("q") ?? "",
          page: Number(url.searchParams.get("page") ?? 1),
          ...(url.searchParams.get("category")
            ? { category: url.searchParams.get("category") }
            : {}),
          ...(url.searchParams.get("state") ? { state: url.searchParams.get("state") } : {}),
        }),
      );
    if (path === "/glossary" && request.method === "POST")
      return json(await glossary.saveGlossaryRecord(db, actor, await readJson(request)));
    if (path === "/glossary/guide" && request.method === "GET")
      return json(await glossary.styleGuide(db, actor));
    if (path === "/glossary/import" && request.method === "POST")
      return json(await glossary.importDictionary(db, actor, await readJson(request)));
    if (path === "/glossary/advice" && request.method === "POST")
      return json(await glossary.glossaryAdvice(db, actor, await readJson(request)));
    const glossaryPath = path.match(/^\/glossary\/([a-f0-9-]+)(?:\/(review))?$/);
    if (glossaryPath) {
      const id = uuid.parse(glossaryPath[1]);
      if (request.method === "GET" && !glossaryPath[2])
        return json(await glossary.glossaryDetail(db, actor, id));
      if (request.method === "POST" && glossaryPath[2] === "review") {
        await glossary.reviewGlossaryRecord(db, actor, id, await readJson(request));
        return json({ ok: true });
      }
    }
    const factPath = path.match(
      /^\/facts\/([a-f0-9-]+)(?:\/(build|sources|claims|review|gaps|sensitive|prepare))?$/,
    );
    if (factPath) {
      const id = uuid.parse(factPath[1]);
      if (request.method === "GET" && !factPath[2])
        return json(await facts.getFactCard(db, actor, id));
      if (request.method === "POST") {
        const operation = factPath[2];
        if (operation === "build") return json(await facts.buildFactCard(db, actor, id));
        if (operation === "prepare") return json(await facts.prepareDraftingInput(db, actor, id));
        const data = await readJson(request);
        if (operation === "sources") return json(await facts.saveFactSource(db, actor, id, data));
        if (operation === "claims") return json(await facts.addFactClaim(db, actor, id, data));
        if (operation === "review") await facts.reviewFactClaim(db, actor, id, data);
        else if (operation === "gaps") await facts.saveFactGaps(db, actor, id, data);
        else if (operation === "sensitive")
          await facts.reviewSensitiveFactCard(db, actor, id, data);
        else throw new CmsError(404, "NOT_FOUND", "Operación factual no encontrada.");
        return json({ ok: true });
      }
    }
    if (path === "/events" && request.method === "GET")
      return json(await events.eventBoard(db, actor));
    if (path === "/events/analyze" && request.method === "POST")
      return json(await events.analyzeEvents(db, actor));
    if (path === "/events/policy" && request.method === "POST") {
      await events.savePolicy(db, actor, await readJson(request));
      return json({ ok: true });
    }
    if (path === "/events/correct" && request.method === "POST")
      return json(await events.correctEvent(db, actor, await readJson(request)));
    if (path === "/events/decision" && request.method === "POST") {
      await events.decideEvent(db, actor, await readJson(request));
      return json({ ok: true });
    }
    const eventHistory = path.match(/^\/events\/([a-f0-9-]+)\/history$/);
    if (eventHistory && request.method === "GET")
      return json(await events.eventHistory(db, actor, uuid.parse(eventHistory[1])));
    if (path === "/rss" && request.method === "GET") return json(await rss.listFeeds(db, actor));
    if (path === "/rss" && request.method === "POST")
      return json({ id: await rss.createFeed(db, actor, await readJson(request)) }, 201);
    if (path === "/rss/import" && request.method === "POST")
      return json(await rss.importFeeds(db, actor, await readJson(request)));
    const feed = path.match(/^\/rss\/([a-f0-9-]+)$/);
    if (feed && request.method === "GET")
      return json(await rss.feedDetail(db, actor, uuid.parse(feed[1])));
    if (feed && request.method === "POST") {
      const data = z
        .object({ version: z.number().int().positive(), feed: z.unknown() })
        .strict()
        .parse(await readJson(request));
      await rss.updateFeed(db, actor, uuid.parse(feed[1]), data.version, data.feed);
      return json({ ok: true });
    }
    const poll = path.match(/^\/rss\/([a-f0-9-]+)\/poll$/);
    if (poll && request.method === "POST") {
      await rss.enqueueFeed(db, actor, uuid.parse(poll[1]));
      return json({ ok: true, queued: true }, 202);
    }
    if (path === "/homepage" && request.method === "GET")
      return json(await homepageAdmin(db, actor));
    const homeModule = path.match(/^\/homepage\/([a-z]+)$/);
    if (homeModule && request.method === "POST") {
      await saveHomepageModule(
        db,
        actor,
        z.enum(moduleIds).parse(homeModule[1]),
        await readJson(request),
      );
      return json({ ok: true });
    }
    if (path === "/references" && request.method === "GET")
      return json(await cms.references(db, actor));
    if (path === "/references" && request.method === "POST") {
      const data = referenceSchema.parse(await readJson(request));
      await cms.addReference(db, actor, data.kind, data);
      return json({ ok: true }, 201);
    }
    if (path === "/sources/verify" && request.method === "POST") {
      const data = z
        .object({ id: uuid, verified: z.boolean() })
        .strict()
        .parse(await readJson(request));
      await cms.verifySource(db, actor, data.id, data.verified);
      return json({ ok: true });
    }
    if (path === "/articles" && request.method === "GET")
      return json(await cms.listArticles(db, actor));
    if (path === "/articles" && request.method === "POST") {
      const id = await cms.createArticle(db, actor, await readJson(request));
      return json({ id }, 201);
    }
    const detail = path.match(/^\/articles\/([a-f0-9-]+)$/);
    if (detail && request.method === "GET")
      return json(await cms.articleDetail(db, actor, uuid.parse(detail[1])));
    if (detail && request.method === "POST") {
      const data = z
        .object({ version: z.number().int().positive(), document: z.unknown() })
        .strict()
        .parse(await readJson(request));
      await cms.saveArticle(db, actor, uuid.parse(detail[1]), data.version, data.document);
      return json({ ok: true });
    }
    const qualityPath = path.match(
      /^\/articles\/([a-f0-9-]+)\/quality(?:\/(run|review|context|section|regenerate))?$/,
    );
    if (qualityPath) {
      const id = uuid.parse(qualityPath[1]);
      if (request.method === "GET" && !qualityPath[2])
        return json(await quality.qualityOverview(db, actor, id));
      if (request.method === "POST") {
        const data = await readJson(request);
        if (qualityPath[2] === "run") return json(await quality.runQuality(db, actor, id, data));
        if (qualityPath[2] === "review") await quality.reviewQuality(db, actor, id, data);
        else if (qualityPath[2] === "context") await quality.setQualityContext(db, actor, id, data);
        else if (qualityPath[2] === "section") await quality.correctSection(db, actor, id, data);
        else if (qualityPath[2] === "regenerate")
          return json(await quality.requestSectionRegeneration(db, actor, id, data));
        else throw new CmsError(404, "NOT_FOUND", "Operación de calidad no encontrada.");
        return json({ ok: true });
      }
    }
    const state = path.match(/^\/articles\/([a-f0-9-]+)\/state$/);
    if (state && request.method === "POST") {
      const data = z
        .object({
          version: z.number().int().positive(),
          state: z.enum(states),
          scheduledAt: z.string().datetime().optional(),
        })
        .strict()
        .parse(await readJson(request));
      await cms.transition(
        db,
        actor,
        uuid.parse(state[1]),
        data.version,
        data.state,
        data.scheduledAt,
      );
      return json({ ok: true });
    }
    const author = path.match(/^\/authors\/([a-f0-9-]+)$/);
    if (author && request.method === "POST") {
      const data = z
        .object({ name: label, bio: z.string().trim().max(2000) })
        .strict()
        .parse(await readJson(request));
      await cms.updateAuthor(db, actor, uuid.parse(author[1]), data.name, data.bio);
      return json({ ok: true });
    }
    if (path === "/users" && request.method === "GET") return json(await cms.listUsers(db, actor));
    if (path === "/users" && request.method === "POST") {
      const data = z
        .object({
          email: z.string().email().max(254),
          name: label,
          password: z.string().min(12).max(128),
          role: z.enum(roles),
        })
        .strict()
        .parse(await readJson(request));
      await cms.createUser(db, actor, data);
      return json({ ok: true }, 201);
    }
    const user = path.match(/^\/users\/([a-f0-9-]+)$/);
    if (user && request.method === "POST") {
      const data = z
        .object({ role: z.enum(roles), active: z.boolean() })
        .strict()
        .parse(await readJson(request));
      await cms.updateUser(db, actor, uuid.parse(user[1]), data.role, data.active);
      return json({ ok: true });
    }
    if (path === "/schedule/run" && request.method === "POST") {
      if (!["superadministrador", "administrador", "editor"].includes(actor.role))
        throw new CmsError(403, "FORBIDDEN", "No autorizado.");
      return json({ published: await cms.runDuePublications(db) });
    }
    throw new CmsError(404, "NOT_FOUND", "Operación no encontrada.");
  } catch (error) {
    if (error instanceof CmsError)
      return json({ error: { code: error.code, message: error.message } }, error.status);
    if (error instanceof z.ZodError)
      return json(
        {
          error: {
            code: "VALIDATION",
            message: "Revisa los campos: datos inválidos o incompletos.",
          },
        },
        400,
      );
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505")
      return json(
        { error: { code: "CONFLICT", message: "El slug o correo ya está registrado." } },
        409,
      );
    log("service_unavailable");
    return json(
      {
        error: {
          code: "UNAVAILABLE",
          message:
            "El CMS no está disponible. Comprueba la conexión y las migraciones con el administrador.",
        },
      },
      503,
    );
  }
}
