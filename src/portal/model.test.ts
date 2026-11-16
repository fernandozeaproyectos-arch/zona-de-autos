import { describe, it, expect } from "vitest";
import { articleSlug, inSection, paragraphs } from "./model";
import { onTopic, normalizeUrl } from "./ingest-policy";
import { newsIntervalMinutes } from "./news-web-policy";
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
  it("runs the web news engine every thirty minutes", () => {
    expect(newsIntervalMinutes).toBe(30);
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
});
