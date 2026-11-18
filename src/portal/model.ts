import type { Database } from "@/integrations/supabase/types";
export type Article = Database["public"]["Tables"]["articles"]["Row"] & {
  source_name: string;
  slug: string;
};
export const articleColumns =
  "id,source_id,guid,url,url_hash,title_en,title_es,title_pt,summary_en,summary_es,summary_pt,title_orig,published_at,image_path,image_url,status,fetched_at,updated_at,body_en,body_es,body_pt" as const;
export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70) || "news"
  );
}
export function articleSlug(a: {
  id: number;
  title_en: string | null;
  title_orig: string | null;
  title_es: string;
}) {
  return `${slugify(a.title_en || a.title_orig || a.title_es)}-${a.id}`;
}
export function paragraphs(a: { body_es: string | null; summary_es: string }) {
  let content: string[] = [];
  try {
    const p: unknown = JSON.parse(a.body_es || "[]");
    if (Array.isArray(p)) content = p.filter((x): x is string => typeof x === "string");
    else if (p && typeof p === "object" && "paragraphs" in p && Array.isArray(p.paragraphs))
      content = p.paragraphs.filter((x: unknown): x is string => typeof x === "string");
    else if (typeof p === "string") content = [p];
  } catch {
    if (a.body_es) content = [a.body_es];
  }
  if (!content.length) content = [a.summary_es];
  return content
    .flatMap((text) => text.split(/\n+/).flatMap(splitEditorialParagraph))
    .filter(Boolean);
}

export function splitEditorialParagraph(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= 850) return [trimmed];
  const sentences = trimmed.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡“«])/u);
  const result: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length + 1 > 650) {
      result.push(current);
      current = "";
    }
    current += `${current ? " " : ""}${sentence}`;
  }
  if (current) result.push(current);
  return result;
}

export function isArticleHeading(text: string) {
  return (
    text.length > 4 &&
    text.length <= 90 &&
    /^[A-ZÁÉÍÓÚÑ]/u.test(text) &&
    !/[.!?:;]$/.test(text) &&
    !/https?:\/\//.test(text)
  );
}
export const sectionNames: Record<string, string> = {
  lanzamientos: "Lanzamientos",
  tecnologia: "Tecnología",
  guias: "Guías",
};
export const keywords: Record<string, string[]> = {
  lanzamientos: [
    "launch",
    "lanz",
    "debut",
    "unveil",
    "reveal",
    "presenta",
    "estrena",
    "new car",
    "new model",
    "prototype",
    "showroom",
  ],
  tecnologia: [
    "tech",
    "bater",
    "electr",
    "capacit",
    "software",
    "conectiv",
    "seguridad",
    "autonom",
    "battery",
    "charging",
    "charger",
    "hybrid",
  ],
  guias: ["guide", "guía", "compra", "elegir", "choose", " compara", "versus", "buying", "consejo"],
};
export function inSection(
  a: { title_es: string; title_en: string | null; summary_es: string },
  section: string,
) {
  const text = `${a.title_es} ${a.title_en || ""} ${a.summary_es}`.toLowerCase();
  return (keywords[section] || []).some((k) => text.includes(k));
}
export function headMeta(
  title: string,
  description: string,
  image?: string,
  type = "website",
  path?: string,
  noindex = false,
) {
  const canonical = path ? new URL(path, "https://zonadeautos.com").href : undefined;
  const socialImage = image?.startsWith("https://")
    ? image
    : "https://zonadeautos.com/descarga.png";
  return {
    links: canonical ? [{ rel: "canonical", href: canonical }] : [],
    meta: [
      { title: `${title} — ZonaDeAutos.com` },
      {
        name: "robots",
        content: noindex
          ? "noindex, follow"
          : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      },
      { property: "og:site_name", content: "Zona de Autos" },
      { property: "og:locale", content: "es_MX" },
      ...(canonical ? [{ property: "og:url", content: canonical }] : []),
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — ZonaDeAutos.com` },
      { property: "og:description", content: description },
      { property: "og:type", content: type },
      { name: "twitter:card", content: "summary_large_image" },
      ...(socialImage?.startsWith("https://")
        ? [
            { property: "og:image", content: socialImage },
            { name: "twitter:image", content: socialImage },
          ]
        : []),
    ],
  };
}
