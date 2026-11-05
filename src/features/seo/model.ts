import { z } from "zod";
export const seoMetadataSchema = z
  .object({
    title: z.string().trim().max(80).optional(),
    description: z.string().trim().max(200).optional(),
    excludeFromIndex: z.boolean().optional(),
    socialMediaId: z.string().uuid().optional(),
  })
  .strict();
export type SeoMetadata = z.infer<typeof seoMetadataSchema>;
export interface SeoContext {
  siteUrl: string | null;
  indexingEnabled: boolean;
}
export const closedSeo: SeoContext = { siteUrl: null, indexingEnabled: false };
export function absoluteUrl(context: SeoContext, path: string) {
  return context.siteUrl ? `${context.siteUrl}${path}` : null;
}
export function serializeJsonLd(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
export function listingPath(category: string | null, page = 1) {
  const base = category ? `/secciones/${encodeURIComponent(category)}` : "/articulos";
  return page > 1 ? `${base}?page=${page}` : base;
}
export function normalizePublicPath(url: URL): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  const path = decoded.replace(/\/+$/, "") || "/";
  const known =
    path === "/" ||
    path === "/articulos" ||
    path === "/vehiculos" ||
    path === "/zona-ia" ||
    /^\/(articulos|secciones)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) ||
    /^\/vehiculos\/[a-z0-9-]+$/.test(path);
  if (!known) return null;
  if (path === "/articulos" || path.startsWith("/secciones/")) {
    const value = url.searchParams.getAll("page");
    const page = value.length === 1 && /^\d+$/.test(value[0]!) ? Number(value[0]) : 1;
    return path + (Number.isSafeInteger(page) && page > 1 && page <= 1000 ? `?page=${page}` : "");
  }
  return path;
}
export function articleHasContent(article: {
  excerpt: string;
  blocks: { type: string; [key: string]: unknown }[];
}) {
  return (
    !!article.excerpt.trim() &&
    article.blocks.some(
      (b) =>
        b.type === "image" ||
        b.type === "video" ||
        (typeof b["text"] === "string" && !!b["text"].trim()) ||
        (Array.isArray(b["items"]) && b["items"].length > 0) ||
        (Array.isArray(b["rows"]) && b["rows"].length > 0) ||
        (typeof b["answer"] === "string" && !!b["answer"].trim()),
    )
  );
}
