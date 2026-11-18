import { rssLookbackDays } from "./rss-dates.ts";
import { rssIntervalMinutes, rssCronExpression } from "./rss-cadence.ts";
import { scheduledRssSettings, scheduledRssSourceFocus } from "./rss-schedule.server.ts";
import { createHash, timingSafeEqual } from "node:crypto";
import { rssFetchTransport } from "./rss-fetch.server.ts";
import { backendFetch } from "./backend-fetch.server.ts";

type Settings = Record<string, string | undefined>;
const tables = ["articles", "sources", "companies", "company_aliases", "people", "rankings"];
const actions = ["health", "select", "insert", "update", "delete", "rss_run"];
const json = (status: number, body: unknown) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Return only fixed categories, never an exception message, URL or credentials.
export function databaseFailureCode(error: unknown): string {
  const parts: string[] = [];
  let current = error;
  for (let i = 0; i < 3 && isObject(current); i++) {
    for (const key of ["name", "code", "message"]) {
      if (typeof current[key] === "string") parts.push(current[key] as string);
    }
    current = current["cause"];
  }
  const description = parts.join(" ").toLowerCase();
  if (/timeout|timedout|etimedout/.test(description)) return "timeout";
  if (/redirect/.test(description)) return "redirect";
  if (/enotfound|eai_again|dns|resolve/.test(description)) return "dns";
  if (/certificate|tls|ssl/.test(description)) return "tls";
  if (/denied|not allowed|forbidden|blocked/.test(description)) return "network_policy";
  if (/signal|abort/.test(description)) return "request_signal";
  if (/econnrefused|econnreset|network|fetch failed|connect/.test(description)) return "connection";
  if (/url|invalid.*input|requestinit/.test(description)) return "request_format";
  return "unclassified";
}

export async function handleOperations(request: Request, settings: Settings): Promise<Response> {
  const secret = settings["ZONA_OPERATIONS_TOKEN"];
  if (!secret || secret.length < 32) return json(503, { error: "Connector token not configured" });
  const supplied = request.headers.get("authorization") ?? "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(supplied), digest(`Bearer ${secret}`)))
    return json(401, { error: "Unauthorized" });
  if (request.method !== "POST") return json(405, { error: "Use POST" });
  // Bound the stream itself, including requests without Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return json(400, { error: "JSON body required" });
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 65536) {
        await reader.cancel();
        return json(413, { error: "Maximum request size is 64 KiB" });
      }
      chunks.push(part.value);
    }
  } catch {
    return json(400, { error: "Cannot read request" });
  }
  let input: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!isObject(parsed)) throw new Error();
    input = parsed;
  } catch {
    return json(400, { error: "Invalid JSON object" });
  }
  const action = input["action"];
  if (action === "generate")
    return json(410, {
      error:
        "This legacy action is retired. Scheduled RSS uses /api/public/ingest with cron authentication.",
    });
  if (typeof action !== "string" || !actions.includes(action))
    return json(400, { error: "Unknown action" });
  const backendReady = Boolean(settings["SUPABASE_URL"] && settings["SUPABASE_SERVICE_ROLE_KEY"]);
  const scheduledSettings = scheduledRssSettings(settings);
  if (action === "health")
    return json(200, {
      ok: true,
      version: 16,
      rssDnsMode: rssFetchTransport() === "cloudflare-fetch" ? "platform" : "pinned-public-ip",
      rssFetchTransport: rssFetchTransport(),
      rssRunViaConnector: true,
      rssCronTracing: true,
      rssCandidateRotation: true,
      rssLookbackDays,
      rssSourceFocus: scheduledRssSourceFocus,
      rssComposer: "narrative-glossary-v2",
      backendConfigured: backendReady,
      newsEngine: scheduledSettings.NEWS_RSS_ENABLED === "true" ? "rss" : "rss-disabled",
      rssEnabled: scheduledSettings.NEWS_RSS_ENABLED === "true",
      rssSourcesConfigured: Boolean(scheduledSettings.NEWS_RSS_ALLOWED_HOSTS),
      automaticGeneration: backendReady && scheduledSettings.NEWS_RSS_ENABLED === "true",
      rssConfigurationSource: "server-deployment-policy",
      schedulerStatus: "not_observed",
      schedule: {
        intervalMinutes: rssIntervalMinutes,
        maxPublications: 5,
        cron: rssCronExpression,
        mode: "24x7",
        timeZone: "America/Bogota",
      },
      tables,
      actions,
    });
  if (!backendReady) return json(503, { error: "Lovable Cloud server credentials unavailable" });
  if (action === "rss_run") {
    const ids = input["sourceIds"];
    const limit = input["limit"] ?? 1;
    if (
      input["enableForThisRun"] !== true ||
      !Array.isArray(ids) ||
      ids.length < 1 ||
      ids.length > 50 ||
      ids.some((id) => typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) ||
      new Set(ids).size !== ids.length ||
      typeof limit !== "number" ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 5 ||
      Object.keys(input).some(
        (key) => !["action", "sourceIds", "limit", "enableForThisRun"].includes(key),
      )
    )
      return json(400, {
        error: "RSS requires explicit enableForThisRun=true, 1–50 unique sourceIds and limit 1–5",
      });
    try {
      const { runRssFromOperations } = await import("./rss-operations.server.ts");
      const result = await runRssFromOperations(ids as number[], limit, settings);
      return json(result.errors ? 207 : 200, {
        ...result,
        trigger: "operations-rss-run",
        configurationPersisted: false,
      });
    } catch {
      return json(503, { error: "RSS execution failed; no manual publication fallback was used" });
    }
  }
  const table = input["table"];
  if (typeof table !== "string" || !tables.includes(table))
    return json(403, { error: "Table not allowed" });
  let url: URL;
  try {
    const base = new URL(settings["SUPABASE_URL"]!);
    if (
      base.protocol !== "https:" ||
      base.username ||
      base.password ||
      base.pathname !== "/" ||
      base.search ||
      base.hash
    )
      throw new Error();
    url = new URL(`/rest/v1/${table}`, base);
  } catch {
    return json(503, { error: "Invalid Cloud backend origin" });
  }
  const id = input["id"];
  if (id !== undefined) {
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      String(id).length === 0 ||
      String(id).length > 200
    )
      return json(400, { error: "Invalid row id" });
    url.searchParams.set("id", `eq.${id}`);
  }
  if (
    (action === "update" || action === "delete") &&
    (id === undefined || input["confirm"] !== true)
  )
    return json(400, { error: "A row id and confirm: true are required" });
  if (
    (action === "insert" || action === "update") &&
    (!isObject(input["data"]) || !Object.keys(input["data"]).length)
  )
    return json(400, { error: "A nonempty data object is required" });
  if (action === "select") {
    const limit = input["limit"] ?? 20;
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 100)
      return json(400, { error: "Limit must be between 1 and 100" });
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("select", "*");
  }
  const key = settings["SUPABASE_SERVICE_ROLE_KEY"]!;
  const headers = new Headers({
    apikey: key,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  });
  // Modern sb_secret_ keys are opaque API keys, not bearer JWTs.
  if (!key.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${key}`);
  const method =
    action === "select"
      ? "GET"
      : action === "insert"
        ? "POST"
        : action === "update"
          ? "PATCH"
          : "DELETE";
  try {
    // Match the existing Cloud SDK: runtime fetch wrappers expect a string or Request.
    const response = await backendFetch(url.href, {
      method,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      ...(method === "POST" || method === "PATCH" ? { body: JSON.stringify(input["data"]) } : {}),
    });
    if (!response.ok)
      return json(502, { error: "Database rejected operation", backendStatus: response.status });
    const text = await response.text();
    try {
      return json(200, { data: text ? JSON.parse(text) : null });
    } catch {
      return json(502, { error: "Database returned an invalid JSON response" });
    }
  } catch (error) {
    return json(502, { error: "Database request failed", failureCode: databaseFailureCode(error) });
  }
}
