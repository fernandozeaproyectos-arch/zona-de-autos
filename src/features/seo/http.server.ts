import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { getCmsPool, transaction } from "../cms/database.server.ts";
import {
  publicHomepage,
  publicListing,
  publicArticleCount,
  publicArticleSitemapPage,
} from "../magazine/public.server.ts";
import { vehicleSeoPage } from "../vehicles/public.server.ts";
import { seoConfiguration } from "./config.server.ts";
import { normalizePublicPath, type SeoContext } from "./model.ts";
export const sitemapPageSize = 250;
const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
export function urlset(entries: { url: string; modified?: string }[]) {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map((e) => `<url><loc>${escapeXml(e.url)}</loc>${e.modified ? `<lastmod>${escapeXml(e.modified)}</lastmod>` : ""}</url>`).join("")}</urlset>`;
}
const indexXml = (urls: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<sitemap><loc>${escapeXml(u)}</loc></sitemap>`).join("")}</sitemapindex>`;
function xmlResponse(request: Request, body: string) {
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`,
    headers = {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "CDN-Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
      ETag: etag,
    };
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : body, { headers });
}
// Optional arguments are internal test seams, never controlled by HTTP/query parameters.
export async function handleSeoRequest(
  request: Request,
  database?: Pool,
  context: SeoContext = seoConfiguration(),
): Promise<Response | null> {
  const url = new URL(request.url),
    path = url.pathname;
  const special =
    path === "/robots.txt" || path === "/sitemap.xml" || path.startsWith("/sitemaps/");
  if (!["GET", "HEAD"].includes(request.method))
    return special
      ? new Response(null, {
          status: 405,
          headers: { Allow: "GET, HEAD", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" },
        })
      : null;
  if (path === "/robots.txt") {
    const body = context.indexingEnabled
      ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /_serverFn/\nSitemap: ${context.siteUrl}/sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n";
    return new Response(request.method === "HEAD" ? null : body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  }
  if (special) {
    if (
      path !== "/sitemap.xml" &&
      !/^\/sitemaps\/(?:pages|(?:articles|vehicles)-[1-9]\d{0,4})\.xml$/.test(path)
    )
      return new Response(null, {
        status: 404,
        headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" },
      });
    if (!context.indexingEnabled || !context.siteUrl) return xmlResponse(request, urlset([]));
    try {
      const db = database ?? getCmsPool(),
        base = context.siteUrl;
      if (path === "/sitemap.xml") {
        const [articles, vehicles] = await Promise.all([
          publicArticleCount(db),
          db
            .query(
              "SELECT count(*) AS n FROM vehicle_records WHERE published_revision_id IS NOT NULL",
            )
            .then((r) => Number(r.rows[0].n)),
        ]);
        const a = Math.ceil(articles / sitemapPageSize),
          v = Math.ceil(vehicles / sitemapPageSize);
        if (a + v + 1 > 50000) throw new Error("Sitemap capacity exceeded");
        return xmlResponse(
          request,
          indexXml([
            `${base}/sitemaps/pages.xml`,
            ...Array.from({ length: a }, (_, i) => `${base}/sitemaps/articles-${i + 1}.xml`),
            ...Array.from({ length: v }, (_, i) => `${base}/sitemaps/vehicles-${i + 1}.xml`),
          ]),
        );
      }
      if (path === "/sitemaps/pages.xml") {
        const entries: { url: string }[] = [];
        const home = await publicHomepage(db);
        if (home.status === "unavailable") throw new Error("Unavailable");
        if (home.sections.some((s) => s.articles.length)) entries.push({ url: base + "/" });
        const listing = await publicListing(null, 1, db);
        if (listing.status === "unavailable") throw new Error("Unavailable");
        if (listing.articles.length) entries.push({ url: base + "/articulos" });
        const categories = (
          await db.query(
            "SELECT DISTINCT t.slug FROM cms_terms t WHERE t.kind='category' ORDER BY t.slug",
          )
        ).rows;
        for (const c of categories) {
          const list = await publicListing(c.slug, 1, db);
          if (list.status === "unavailable") throw new Error("Unavailable");
          if (list.articles.length) entries.push({ url: `${base}/secciones/${c.slug}` });
        }
        const vehicles = await transaction(db, async (c) => {
          await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
          return vehicleSeoPage(c, 0, 100);
        });
        if (vehicles.indexable.length) entries.push({ url: base + "/vehiculos" });
        return xmlResponse(request, urlset(entries));
      }
      const match = path.match(/^\/sitemaps\/(articles|vehicles)-(\d+)\.xml$/)!;
      const offset = (Number(match[2]) - 1) * sitemapPageSize;
      const entries = await transaction(db, async (c) => {
        await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
        if (match[1] === "articles")
          return (await publicArticleSitemapPage(c, offset, sitemapPageSize)).map((a) => ({
            url: `${base}/articulos/${a.slug}`,
            modified: a.modifiedAt ?? a.publishedAt,
          }));
        return (await vehicleSeoPage(c, offset, sitemapPageSize)).indexable.map((v) => ({
          url: base + v.path!,
          modified: v.updatedAt,
        }));
      });
      return xmlResponse(request, urlset(entries));
    } catch {
      return new Response("Sitemap temporalmente no disponible", {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
          "Retry-After": "60",
        },
      });
    }
  }
  const canonical = normalizePublicPath(url);
  if (canonical) {
    const originChange = context.indexingEnabled && context.siteUrl !== url.origin;
    if (originChange || canonical !== url.pathname + url.search)
      return new Response(null, {
        status: 301,
        headers: {
          Location: originChange ? context.siteUrl + canonical : canonical,
          "Cache-Control": "no-store",
        },
      });
  }
  return null;
}
