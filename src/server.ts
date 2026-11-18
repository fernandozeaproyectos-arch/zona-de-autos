import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
    },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/api/cloud-operations") {
        const { handleOperations } = await import("./portal/operations.server");
        return await handleOperations(request, process.env);
      }
      if (url.pathname === "/api/public/ingest" && request.method === "POST") {
        const bg = await import("./portal/rss-background.server");
        // Nitro's Cloudflare preset exposes ExecutionContext.waitUntil on the request.
        const runtime = bg.hasWaitUntil(ctx) ? ctx : bg.hasWaitUntil(request) ? request : null;
        if (runtime) return await bg.acceptScheduledIngestion(request, runtime);
      }
      if (url.pathname === "/news-sitemap.xml") {
        url.pathname = "/api/public/sitemap.xml";
        url.search = "?kind=news";
        request = new Request(url, request);
      } else if (url.pathname === "/sitemap.xml" || url.pathname === "/robots.txt") {
        url.pathname = `/api/public${url.pathname}`;
        request = new Request(url, request);
      } else if (
        url.pathname.startsWith("/data/images/") ||
        url.pathname.startsWith("/static/img/")
      ) {
        const path = url.pathname.slice(1);
        url.pathname = "/api/public/media";
        url.search = new URLSearchParams({ path }).toString();
        request = new Request(url, request);
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const result = await normalizeCatastrophicSsrResponse(response);
      if (result.status >= 400 || /^\/(panel|auth|search)(\/|$)/.test(url.pathname)) {
        const headers = new Headers(result.headers);
        headers.set("X-Robots-Tag", "noindex, follow");
        return new Response(result.body, {
          status: result.status,
          statusText: result.statusText,
          headers,
        });
      }
      return result;
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store",
        },
      });
    }
  },
};
