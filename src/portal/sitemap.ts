import { articleSlug } from "./model";
const origin = "https://zonadeautos.com";
export type SitemapArticle = {
  id: number;
  title_en: string | null;
  title_orig: string | null;
  title_es: string;
  published_at: number | null;
  fetched_at: number;
  updated_at: number | null;
};
export const xmlEscape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!,
  );
export function renderSitemap(rows: SitemapArticle[], news = false, now = Date.now()) {
  const urls = news
    ? []
    : ["/", "/seccion/lanzamientos", "/seccion/tecnologia", "/seccion/guias", "/acerca-de"].map(
        (path) => `<url><loc>${origin}${path}</loc></url>`,
      );
  const selected = news
    ? rows
        .filter((a) => a.fetched_at * 1000 >= now - 48 * 3600000 && a.fetched_at * 1000 <= now)
        .slice(0, 1000)
    : rows;
  for (const a of selected) {
    const modified = Math.max(a.fetched_at || 0, a.updated_at || 0);
    urls.push(
      `<url><loc>${origin}/news/${xmlEscape(articleSlug(a))}</loc>${modified ? `<lastmod>${new Date(modified * 1000).toISOString()}</lastmod>` : ""}${news ? `<news:news><news:publication><news:name>Zona de Autos</news:name><news:language>es</news:language></news:publication><news:publication_date>${new Date(a.fetched_at * 1000).toISOString()}</news:publication_date><news:title>${xmlEscape(a.title_es)}</news:title></news:news>` : ""}</url>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${news ? ' xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"' : ""}>${urls.join("")}</urlset>`;
}
