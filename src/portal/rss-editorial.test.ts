import { describe, it, expect } from "vitest";
import { composeEditorial, editorialGlossary } from "./rss-editorial";
const source = {
  title: "Nissan Kicks llega a México",
  sourceName: "Fuente de prueba",
  url: "https://source.example/kicks",
  paragraphs: [
    "El Nissan Kicks llega a México con un precio inicial de 550.000 pesos mexicanos.",
    "El Nissan Kicks entrega 180 hp.",
    "El Nissan Kicks tiene un par motor de 250 Nm.",
    "El Nissan Kicks ofrece una autonomía de hasta 500 km en ciclo WLTP.",
    "El Nissan Kicks incorpora una batería de 60 kWh.",
    "El Nissan Kicks ofrece 5 plazas.",
  ],
};
describe("fact-based editorial rules without AI", () => {
  it("has an extensive contextual glossary and deterministic varied composition", () => {
    expect(Object.values(editorialGlossary).flat().length).toBeGreaterThanOrEqual(110);
    const a = composeEditorial(source)!;
    expect(a).not.toBeNull();
    expect(composeEditorial(source)).toEqual(a);
    const variants = Array.from({ length: 12 }, (_, i) =>
      composeEditorial({ ...source, url: `https://source.example/car-${i}` }),
    );
    expect(new Set(variants.map((v) => v?.summary)).size).toBeGreaterThan(1);
    expect(new Set(variants.map((v) => v?.fingerprint)).size).toBe(1);
  });
  it("retains every amount, model, unit and measurement qualifier with evidence", () => {
    const a = composeEditorial(source)!;
    expect(a.facts).toHaveLength(6);
    for (const fact of a.facts) {
      expect(fact.evidence).toContain(fact.value);
      expect(a.paragraphs.join(" ")).toContain(fact.value);
    }
    expect(a.paragraphs.join(" ")).toContain("hasta 500 km en ciclo WLTP");
    expect(a.title).toContain("Nissan Kicks");
    expect(a.title).toContain("México");
    expect(a.paragraphs.join(" ")).not.toContain("260");
    expect(a.paragraphs).not.toEqual(source.paragraphs);
  });
  it("rejects missing facts, rumors, negation and mixing models", () => {
    expect(composeEditorial({ ...source, paragraphs: source.paragraphs.slice(0, 2) })).toBeNull();
    expect(
      composeEditorial({
        ...source,
        paragraphs: source.paragraphs.map((p) => p.replace("El Nissan", "No, el Nissan")),
      }),
    ).toBeNull();
    expect(
      composeEditorial({
        ...source,
        paragraphs: source.paragraphs.map((p) =>
          p.replace("El Nissan Kicks", "El Nissan Kicks y el Toyota RAV4"),
        ),
      }),
    ).toBeNull();
    expect(
      composeEditorial({
        ...source,
        paragraphs: source.paragraphs.map((p) => p + " frente a su rival."),
      }),
    ).toBeNull();
  });
  it("does not drop conditional claims or autonomy test-cycle qualifications", () => {
    expect(
      composeEditorial({
        ...source,
        paragraphs: source.paragraphs.map((p) => p.replace("El Nissan", "Si el Nissan")),
      }),
    ).toBeNull();
    const result = composeEditorial({
      ...source,
      paragraphs: source.paragraphs.map((p) => p.replace("en ciclo WLTP", "(CLTC)")),
    })!;
    expect(result.facts.some((f) => f.kind === "range")).toBe(false);
    const capacity = composeEditorial({
      ...source,
      paragraphs: source.paragraphs.map((p) => p.replace("60 kWh", "60 kWh útiles")),
    })!;
    expect(capacity.paragraphs.join(" ")).toContain("60 kWh útiles");
  });
  it("does not assign other-market facts or model variants to the Mexican story", () => {
    const result = composeEditorial({
      ...source,
      paragraphs: [
        ...source.paragraphs,
        "El Nissan Kicks ofrece una inversión de 900 millones de pesos en Colombia.",
        "La versión Advance del Nissan Kicks crea 200 empleos.",
      ],
    })!;
    expect(result.facts.some((f) => f.kind === "investment" || f.kind === "jobs")).toBe(false);
  });
  it("detects the same fact set independently of paragraph order and changes when a real amount changes", () => {
    const a = composeEditorial(source)!;
    expect(
      composeEditorial({ ...source, paragraphs: [...source.paragraphs].reverse() })?.fingerprint,
    ).toBe(a.fingerprint);
    expect(
      composeEditorial({
        ...source,
        paragraphs: source.paragraphs.map((p) => p.replace("550.000", "560.000")),
      })?.fingerprint,
    ).not.toBe(a.fingerprint);
  });
  it("composes event and industrial templates using named facts", () => {
    const event = composeEditorial({
      title: "Salón del Automóvil de México: convocatoria",
      sourceName: "Organizador",
      url: "https://source.example/event",
      paragraphs: [
        "El Salón del Automóvil de México se celebrará el 20 de noviembre de 2026.",
        "El Salón del Automóvil de México se realizará en el Centro Citibanamex.",
        "El Salón del Automóvil de México contará con 120 expositores.",
        "El Salón del Automóvil de México es organizado por AMDA.",
      ],
    });
    expect(event?.facts).toHaveLength(4);
    const industry = composeEditorial({
      title: "Nissan invierte en México",
      sourceName: "Fabricante",
      url: "https://source.example/industry",
      paragraphs: [
        "Nissan invierte 100 millones de dólares en México.",
        "Nissan crea 500 empleos.",
        "Nissan anuncia una capacidad de producción de 100000 vehículos al año.",
        "Nissan organiza una exposición que se celebrará el 20 de noviembre de 2026.",
      ],
    });
    expect(industry?.facts).toHaveLength(4);
  });
});
