import type { SeoContext } from "./model.ts";
export function seoConfiguration(
  env: Record<string, string | undefined> = process.env,
): SeoContext {
  let siteUrl: string | null = null;
  try {
    const u = new URL(env["SEO_SITE_URL"] ?? "");
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.pathname === "/" &&
      !u.search &&
      !u.hash &&
      !u.port &&
      u.hostname.includes(".") &&
      !/^\d+(\.\d+){3}$/.test(u.hostname) &&
      !u.hostname.endsWith(".localhost") &&
      !u.hostname.endsWith(".local")
    )
      siteUrl = u.origin;
  } catch {
    /* Missing or invalid config fails closed. */
  }
  return {
    siteUrl,
    indexingEnabled:
      !!siteUrl && env["APP_ENV"] === "production" && env["SEO_INDEXING_ENABLED"] === "true",
  };
}
