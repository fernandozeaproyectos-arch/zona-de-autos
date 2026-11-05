import { handleBusinessRequest } from "./features/business/http.server";
import { handleCommunityRequest } from "./features/community/http.server";
import { handleSeoRequest } from "./features/seo/http.server";
import { seoConfiguration } from "./features/seo/config.server";
import "./lib/error-capture";
import { handleCmsRequest } from "./features/cms/http.server";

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
      const businessResponse = await handleBusinessRequest(request);
      if (businessResponse) return businessResponse;
      const communityResponse = await handleCommunityRequest(request);
      if (communityResponse) return communityResponse;
      const cmsResponse = await handleCmsRequest(request);
      if (cmsResponse) return cmsResponse;
      const seoResponse = await handleSeoRequest(request);
      if (seoResponse) return seoResponse;
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const result = await normalizeCatastrophicSsrResponse(response);
      const responseHeaders = new Headers(result.headers);
      if (!seoConfiguration().indexingEnabled || result.status >= 400)
        responseHeaders.set("X-Robots-Tag", "noindex, follow");
      const normalized = new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
      if (["/admin", "/admin/"].includes(new URL(request.url).pathname)) {
        const headers = new Headers(normalized.headers);
        headers.set("Cache-Control", "no-store, private");
        headers.set("X-Robots-Tag", "noindex, nofollow");
        headers.set("Content-Security-Policy", "frame-ancestors 'none'");
        headers.set("X-Frame-Options", "DENY");
        headers.set("Referrer-Policy", "same-origin");
        return new Response(normalized.body, { status: normalized.status, headers });
      }
      const path = new URL(request.url).pathname;
      if (
        path === "/" ||
        path.startsWith("/articulos") ||
        path.startsWith("/secciones/") ||
        path.startsWith("/vehiculos") ||
        [
          "/buscar",
          "/comparador",
          "/calculadoras",
          "/zona-ia",
          "/comunidad",
          "/comercial",
          "/privacidad",
        ].includes(path)
      ) {
        const headers = new Headers(normalized.headers);
        headers.set("Cache-Control", "no-store");
        return new Response(normalized.body, { status: normalized.status, headers });
      }
      return normalized;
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
