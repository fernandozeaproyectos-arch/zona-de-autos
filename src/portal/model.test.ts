import { describe, it, expect } from "vitest";
import { articleSlug, inSection, paragraphs, isArticleHeading } from "./model";
import { onTopic, normalizeUrl } from "./ingest-policy";
describe("imported source behavior", () => {
  it("preserves article identifiers in canonical URLs", () => {
    expect(
      articleSlug({
        id: 156,
        title_en: "Lamborghini Temerario",
        title_orig: null,
        title_es: "Lamborghini",
      }),
    ).toBe("lamborghini-temerario-156");
  });
  it("keeps original tracking normalization", () => {
    expect(normalizeUrl("http://example.com/car?utm_source=x&edition=2026#main")).toBe(
      "https://example.com/car?edition=2026",
    );
  });
  it("preserves motorsport exclusion", () => {
    expect(onTopic("Fórmula 1 nuevo monoplaza", "")).toBe(false);
    expect(onTopic("Lamborghini estrena superdeportivo", "")).toBe(true);
  });
  it("preserves technology section keywords", () => {
    expect(
      inSection(
        { title_es: "Nueva batería eléctrica", title_en: null, summary_es: "" },
        "tecnologia",
      ),
    ).toBe(true);
    expect(
      inSection({ title_es: "Koenigsegg Jesko", title_en: null, summary_es: "" }, "tecnologia"),
    ).toBe(false);
  });
  it("preserves article paragraphs", () => {
    expect(paragraphs({ body_es: '["Primero","Segundo"]', summary_es: "Resumen" })).toEqual([
      "Primero",
      "Segundo",
    ]);
  });
  it("separates legacy text walls without losing sentences", () => {
    const sentences = Array.from(
      { length: 20 },
      (_, i) => `Esta es la frase ${i} de una noticia que debe conservarse completa.`,
    );
    const blocks = paragraphs({
      body_es: JSON.stringify([sentences.join(" ")]),
      summary_es: "Resumen",
    });
    expect(blocks.length).toBeGreaterThan(1);
    expect(blocks.join(" ")).toBe(sentences.join(" "));
  });
  it("renders plain text and line breaks instead of silently replacing them with a summary", () => {
    expect(
      paragraphs({ body_es: "Primer párrafo.\n\nSegundo párrafo.", summary_es: "Resumen" }),
    ).toEqual(["Primer párrafo.", "Segundo párrafo."]);
    expect(isArticleHeading("Qué cambia en el mantenimiento")).toBe(true);
    expect(isArticleHeading("Una frase completa termina aquí.")).toBe(false);
  });
});
