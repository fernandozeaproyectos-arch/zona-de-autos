import { describe, it, expect } from "vitest";
import { articleSchema, jsonLd } from "./seo";
import { headMeta, type Article } from "./model";
import { renderSitemap } from "./sitemap";
const article = {
  id: 168,
  title_en: null,
  title_orig: "Mazda 3 México",
  title_es: "Mazda 3 en México & novedades",
  summary_es: "Información confirmada por la fuente.",
  source_name: "Fuente original",
  url: "https://source.example/article",
  image_path: "https://source.example/cover.jpg",
  image_url: null,
  fetched_at: 1794976679,
  published_at: 1794800000,
  updated_at: 1794800001,
  body_es: JSON.stringify(["Primer párrafo.", "Segundo párrafo."]),
} as Article;
describe("search and assistant metadata integrity", () => {
  it("uses portal publication time, preserves source citation date, and never backdates modification", () => {
    const schema = articleSchema(article)["@graph"][0]!;
    expect(schema).toMatchObject({
      datePublished: new Date(article.fetched_at * 1000).toISOString(),
      dateModified: new Date(article.fetched_at * 1000).toISOString(),
      citation: {
        url: article.url,
        datePublished: new Date(article.published_at! * 1000).toISOString(),
      },
    });
    expect(JSON.stringify(schema)).toContain("https://zonadeautos.com/news/");
    expect(
      JSON.stringify(articleSchema({ ...article, image_path: "data:image/png;base64,x" })),
    ).not.toContain("data:image");
  });
  it("escapes script delimiters and supplies absolute canonical/social URLs", () => {
    expect(jsonLd({ title: "</script><script>bad</script>" })).not.toContain("<");
    const meta = headMeta("Portada", "Descripción", undefined, "website", "/?page=2");
    expect(meta.links).toEqual([{ rel: "canonical", href: "https://zonadeautos.com/?page=2" }]);
    expect(meta.meta).toContainEqual({
      property: "og:url",
      content: "https://zonadeautos.com/?page=2",
    });
    expect(
      headMeta("Buscar", "Archivo", undefined, "website", undefined, true).meta,
    ).toContainEqual({ name: "robots", content: "noindex, follow" });
  });
  it("escapes news titles and includes only actual last-48-hour portal publications", () => {
    const now = article.fetched_at * 1000 + 1000;
    const xml = renderSitemap(
      [article, { ...article, id: 1, fetched_at: article.fetched_at - 49 * 3600 }],
      true,
      now,
    );
    expect(xml).toContain("xmlns:news");
    expect(xml).toContain("México &amp; novedades");
    expect(xml.match(/<news:news>/g) || []).toHaveLength(1);
    expect(xml).toContain(new Date(article.fetched_at * 1000).toISOString());
    expect(renderSitemap([article])).not.toContain("/showroom");
    expect(renderSitemap([article])).toContain("<lastmod>");
  });
});
