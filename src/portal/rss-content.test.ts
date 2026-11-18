import { describe, it, expect } from "vitest";
import {
  discoverFeedLinks,
  extractStory,
  validateStory,
  relevance,
  feedPriority,
  embedUrl,
} from "./rss-content";
import { articleMedia } from "./article-media";
import { paragraphs } from "./model";
export const sourceParagraphs = Array.from(
  { length: 4 },
  (_, i) =>
    `Párrafo ${i + 1}. La nueva camioneta llega a México como parte del lanzamiento confirmado por la marca. El anuncio describe las características del vehículo y su disponibilidad en el mercado mexicano. La información procede de la presentación del fabricante y conserva los datos originales sin añadir cifras ni conclusiones que no aparecen en el artículo de origen.`,
);
export const storyHtml = `<html lang="es-MX"><head><meta property="og:image" content="https://cdn.example.com/cover.jpg"><meta property="article:published_time" content="2026-11-17T13:00:00Z"></head><body><h1>Una nueva camioneta llega a México</h1><article>${sourceParagraphs.map((p) => `<p>${p}</p>`).join("")}<aside><p>Este anuncio no debe formar parte del artículo.</p></aside><figure><img src="https://cdn.example.com/interior.jpg" alt="Interior del vehículo"></figure><video src="https://cdn.example.com/film.mp4"></video><iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe><iframe src="https://evil.example/frame"></iframe></article></body></html>`;
describe("RSS source integrity and Mexico priority", () => {
  it("preserves every paragraph without cutting or generating text", () => {
    const result = extractStory(storyHtml, "https://source.example/noticia");
    expect(result.paragraphs).toEqual(sourceParagraphs);
    expect(validateStory(result)).toBeNull();
    expect(result.media.map((m) => m.type)).toEqual(["image", "video", "embed"]);
  });
  it("rejects truncated feeds, unsupported languages, restricted text and missing cover", () => {
    const result = extractStory(storyHtml, "https://source.example/noticia");
    expect(validateStory({ ...result, paragraphs: ["Un resumen..."] })).toBe("incomplete_body");
    expect(validateStory({ ...result, language: "en" })).toBe("language_not_spanish");
    expect(validateStory({ ...result, paragraphs: [...result.paragraphs, "Continuar..."] })).toBe(
      "truncated_or_restricted",
    );
    expect(validateStory({ ...result, image: null })).toBe("missing_title_or_cover");
  });
  it("prioritizes Mexican launches over Latin America and excludes unrelated and rumors", () => {
    expect(relevance("Lanzamiento de nueva camioneta en México", "")).toBe(100);
    expect(relevance("Nueva camioneta en Colombia", "")).toBe(50);
    expect(relevance("Nueva camioneta en España", "")).toBe(0);
    expect(relevance("Rumores del nuevo auto en México", "")).toBe(0);
    expect(relevance("Evento de fútbol en México", "")).toBe(0);
  });
  it("permits only supported embeds and preserves legacy article bodies", () => {
    expect(embedUrl("https://evil.example/embed/abcdefghijk", "https://source.example")).toBeNull();
    expect(embedUrl("javascript:alert(1)", "https://source.example")).toBeNull();
    const story = extractStory(storyHtml, "https://source.example");
    const body = JSON.stringify({ version: 1, paragraphs: story.paragraphs, media: story.media });
    expect(paragraphs({ body_es: body, summary_es: "" })).toEqual(sourceParagraphs);
    expect(articleMedia(body)).toHaveLength(3);
    expect(
      articleMedia(
        JSON.stringify({ media: [{ type: "embed", url: "https://evil.example/frame" }] }),
      ),
    ).toEqual([]);
    expect(paragraphs({ body_es: '["Contenido anterior."]', summary_es: "" })).toEqual([
      "Contenido anterior.",
    ]);
  });
});

it("extracts article-specific containers without taking unrelated navigation or page text", () => {
  const html = storyHtml
    .replace("<article>", '<main><div class="entry-content">')
    .replace(
      "</article>",
      "</div><aside><p>Un artículo lateral ajeno al contenido.</p></aside></main>",
    );
  expect(extractStory(html, "https://source.example/noticia").paragraphs).toEqual(sourceParagraphs);
});

it("prefers Elementor's actual post content over unrelated main-page material", () => {
  const html = storyHtml
    .replace(
      "<article>",
      '<main><p>Material ajeno a la noticia principal que no debe publicarse como parte del artículo.</p><div class="elementor-widget-theme-post-content">',
    )
    .replace("</article>", "</div></main>");
  expect(extractStory(html, "https://source.example/noticia").paragraphs).toEqual(sourceParagraphs);
});

describe("publisher feed discovery", () => {
  it("finds relative RSS and Atom links, ignores cross-host and unsafe URLs", () => {
    expect(
      discoverFeedLinks(
        `<html><head>
      <link rel="alternate" type="application/rss+xml" href="/feed/">
      <link rel="alternate" type="application/atom+xml" href="https://www.source.example/atom">
      <link rel="alternate" type="application/rss+xml" href="https://other.example/feed">
      <link rel="alternate" type="application/rss+xml" href="http://source.example/feed">
      <link rel="alternate" type="text/html" href="/noticias">
    </head></html>`,
        "https://source.example/",
      ),
    ).toEqual(["https://source.example/feed/", "https://www.source.example/atom"]);
  });
});

describe("false scope rejections", () => {
  it("accepts a car brand headline without a generic vehicle word", () => {
    expect(relevance("Mazda MX-5 RF Club 2027 llega a México con caja manual", "")).toBe(100);
  });
  it("does not reject a story because its body says podría", () => {
    expect(
      relevance("Volkswagen Lamando: el nuevo sedán", "Se presentará en México; podría costar más."),
    ).toBe(100);
  });
  it("still rejects speculative headlines", () => {
    expect(relevance("Volkswagen Tempest, ¿podría llegar a México?", "")).toBe(0);
  });
  it("queues regionless automotive excerpts at low priority but requires region in the body", () => {
    expect(feedPriority("Honda llevará el Civic Type R 2027 al Auto Show", "")).toBe(10);
    expect(relevance("Honda llevará el Civic Type R 2027 al Auto Show", "")).toBe(0);
  });
  it("counts Sudamérica as Latin America", () => {
    expect(relevance("Nueva van de Volkswagen para Sudamérica", "")).toBe(50);
  });
});

