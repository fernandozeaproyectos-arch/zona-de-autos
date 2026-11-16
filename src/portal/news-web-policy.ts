export const newsIntervalMinutes = 30;
export const plainText = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function meta(html: string, name: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = Object.fromEntries(
      [...tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map((m) => [
        m[1]!.toLowerCase(),
        m[2]!,
      ]),
    );
    if (attrs["property"] === name || attrs["name"] === name) return attrs["content"] ?? "";
  }
  return "";
}

export function discoverStories(html: string, base: string): string[] {
  const origin = new URL(base).origin;
  const links = new Set<string>();
  for (const match of html.matchAll(
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    try {
      const url = new URL(match[1]!.replace(/&amp;/g, "&"), base);
      const title = plainText(match[2]!);
      if (
        url.origin !== origin ||
        url.pathname.split("/").filter(Boolean).at(-1)!.length < 18 ||
        /\/(tag|category|author|search|feed|rss|privacy|contact|about|login|page)\b/i.test(
          url.pathname,
        ) ||
        /\.(xml|jpg|png|pdf)$/i.test(url.pathname) ||
        title.length < 25
      )
        continue;
      url.hash = "";
      for (const key of [...url.searchParams.keys()])
        if (key.startsWith("utm_")) url.searchParams.delete(key);
      links.add(url.href);
      if (links.size >= 6) break;
    } catch {
      /* Not a story link. */
    }
  }
  return [...links];
}

export function extractStory(html: string, url: string, now = Date.now()) {
  const article =
    html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ??
    html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ??
    "";
  let title = meta(html, "og:title");
  let description = meta(html, "og:description") || meta(html, "description");
  let date = meta(html, "article:published_time");
  let image = meta(html, "og:image");
  let body = (article.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? [])
    .map(plainText)
    .filter((p) => p.length > 65)
    .slice(0, 12)
    .join("\n");
  function visit(value: unknown, depth = 0): void {
    if (depth > 8 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const child of value) visit(child, depth + 1);
      return;
    }
    const node = value as Record<string, unknown>;
    if (/NewsArticle|Article|BlogPosting/.test(String(node["@type"]))) {
      if (typeof node["headline"] === "string") title = node["headline"];
      if (typeof node["description"] === "string") description = node["description"];
      if (typeof node["datePublished"] === "string") date = node["datePublished"];
      if (typeof node["articleBody"] === "string") body = plainText(node["articleBody"]);
      const img = Array.isArray(node["image"]) ? node["image"][0] : node["image"];
      if (typeof img === "string") image = img;
      else if (img && typeof img === "object" && typeof img.url === "string") image = img.url;
    }
    for (const child of Object.values(node))
      if (child && typeof child === "object") visit(child, depth + 1);
  }
  for (const script of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visit(JSON.parse(script[1]!));
    } catch {
      /* Invalid publisher metadata. */
    }
  }
  const published = Date.parse(date);
  if (
    !Number.isFinite(published) ||
    published > now + 3600000 ||
    now - published > 7 * 86400000 ||
    title.length < 15 ||
    `${description} ${body}`.length < 150
  )
    return null;
  try {
    image = image ? new URL(image, url).href : "";
  } catch {
    image = "";
  }
  return {
    title: plainText(title),
    text: `${plainText(description)}\n${body}`.slice(0, 8000),
    image,
    published: Math.floor(published / 1000),
  };
}

export function validateEdition(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("Invalid generated edition");
  const result: Record<string, { title: string; summary: string; paragraphs: string[] }> = {};
  for (const lang of ["es", "en", "pt"]) {
    const edition = (value as Record<string, unknown>)[lang] as Record<string, unknown> | undefined;
    if (
      !edition ||
      typeof edition["title"] !== "string" ||
      edition["title"].length < 15 ||
      edition["title"].length > 240 ||
      typeof edition["summary"] !== "string" ||
      edition["summary"].length < 40 ||
      edition["summary"].length > 600 ||
      !Array.isArray(edition["paragraphs"]) ||
      edition["paragraphs"].length < 2 ||
      edition["paragraphs"].length > 4 ||
      edition["paragraphs"].some((p) => typeof p !== "string" || p.length < 40 || p.length > 1600)
    )
      throw new Error("Incomplete generated edition");
    result[lang] = {
      title: plainText(edition["title"]),
      summary: plainText(edition["summary"]),
      paragraphs: edition["paragraphs"].map((p) => plainText(p)),
    };
  }
  return result;
}
