import { describe, it, expect } from "vitest";
import { cleanNarrativeParagraphs, composeNarrative, paraphraseAutomotive } from "./rss-narrative";
const intro =
  "El Salón de la Movilidad tendrá una nueva edición en México. La convocatoria reúne a fabricantes y representantes del sector automotriz, con actividades dedicadas a lanzamientos, movilidad y tecnología. La información publicada describe el programa del encuentro y las condiciones de participación para los visitantes. El calendario se conserva tal como aparece en la fuente original.";
const input = {
  title: "México prepara una nueva exposición del sector automotriz",
  sourceName: "Fuente de prueba",
  url: "https://source.example/evento",
  paragraphs: [
    intro,
    "La organización indicó que el programa se dará a conocer a través de su sitio oficial. El acceso a la información se mantendrá disponible para los asistentes y para los representantes de las marcas. No se han anunciado cambios en el calendario de las actividades. Las condiciones comunicadas distinguen las presentaciones de vehículos y los encuentros profesionales previstos durante la exposición.",
    "El contenido de las presentaciones se difundirá con el objetivo de explicar las propuestas de movilidad que participan en el evento. Por otra parte, los visitantes podrán consultar la información publicada por cada fabricante. Los datos corresponden a las comunicaciones de los organizadores y no establecen previsiones sobre ventas, inversiones o resultados económicos del encuentro.",
    "La programación incluye actividades para profesionales del automóvil y espacios para el público. La organización publicará los detalles de acceso en sus canales oficiales, de acuerdo con la información del encuentro. Los interesados deberán consultar las condiciones específicas de cada actividad antes de acudir. Esta información cierra la nota de origen con una oración completa.",
  ],
};
describe("Glamour-style automotive narrative pipeline", () => {
  it("accepts complete narrative event news without requiring four numeric facts", () => {
    const draft = composeNarrative(input)!;
    expect(draft).not.toBeNull();
    expect(draft.facts).toHaveLength(0);
    expect(draft.method).toBe("narrative-glossary");
    expect(draft.paragraphs).toHaveLength(4);
    expect(draft.summary).toBe(draft.paragraphs[0]);
    expect(draft.title).toBe(input.title);
    expect(draft.paragraphs.at(-1)).toContain("una oración completa.");
    expect(draft.evidence).toHaveLength(4);
  });
  it("preserves quotes, numeric specifications, dates, model names and negations", () => {
    const text =
      "Toyota RAV4 no cambia sus 180 CV ni los 250 Nm; la batería conserva 60 kWh, según explicó Toyota México. La marca indicó: «El modelo no cambia sus cifras de 2026, sin embargo, mantiene 5 plazas». El precio es de 550.000 pesos y la presentación será el 20 de noviembre de 2026.";
    const result = paraphraseAutomotive(text, input.url, 1);
    for (const protectedText of [
      "Toyota RAV4",
      "no cambia",
      "180 CV",
      "250 Nm",
      "60 kWh",
      "Toyota México",
      "«El modelo no cambia sus cifras de 2026, sin embargo, mantiene 5 plazas»",
      "550.000",
      "20 de noviembre de 2026",
    ])
      expect(result).toContain(protectedText);
  });
  it("preserves cross-paragraph quotation boundaries and avoids replacement cascades", () => {
    const quote =
      "«La marca se encuentra disponible a través de sus representantes y no ha dado a conocer cambios.";
    expect(paraphraseAutomotive(quote, input.url, 0)).toBe(quote);
    const single =
      "La portavoz dijo: ‘la marca se encuentra disponible a través de sus canales oficiales.";
    expect(paraphraseAutomotive(single, input.url, 1)).toBe(single);
    expect(
      paraphraseAutomotive(
        "La marca explicó que se encuentra disponible a través de una plataforma.",
        input.url,
        1,
      ),
    ).not.toContain("se está disponible");
  });
  it("is deterministic, varies across stories and deduplicates the same source body across URLs and titles", () => {
    expect(composeNarrative(input)).toEqual(composeNarrative(input));
    const variants = Array.from({ length: 12 }, (_, i) =>
      composeNarrative({ ...input, url: `https://source.example/event-${i}` }),
    );
    expect(new Set(variants.map((item) => item?.paragraphs.join(" "))).size).toBeGreaterThan(1);
    expect(new Set(variants.map((item) => item?.fingerprint)).size).toBe(1);
    expect(
      composeNarrative({
        ...input,
        title: "Otra cobertura del mismo encuentro automotriz en México",
      })?.fingerprint,
    ).toBe(composeNarrative(input)?.fingerprint);
  });
  it("removes interface paragraphs and exact duplicates before composition, not automotive statements", () => {
    expect(
      cleanNarrativeParagraphs([
        "Publicidad",
        "Iniciar sesión",
        intro,
        intro,
        "El automóvil utiliza una cuenta conectada y correo electrónico.",
      ]),
    ).toEqual([intro, "El automóvil utiliza una cuenta conectada y correo electrónico."]);
    expect(composeNarrative({ ...input, paragraphs: [intro, intro, intro, intro] })).toBeNull();
  });
  it("does not merge technical paragraphs that differ by case-sensitive units", () => {
    const one =
      "El sistema de prueba utiliza 10 mW para la señal de control y mantiene las condiciones descritas por el fabricante.";
    const two = one.replace("10 mW", "10 MW");
    const draft = composeNarrative({ ...input, paragraphs: [...input.paragraphs, one, two] })!;
    expect(draft.paragraphs).toHaveLength(6);
    expect(draft.paragraphs.join(" ")).toContain("10 mW");
    expect(draft.paragraphs.join(" ")).toContain("10 MW");
    expect(
      paraphraseAutomotive(
        "La marca informó: ‘se encuentra disponible a través de sus canales’. La presentación se realizará en México.",
        input.url,
        0,
      ),
    ).toContain("‘se encuentra disponible a través de sus canales’");
  });
  it("does not cut long articles or paragraphs or create numbered recipe-style summaries", () => {
    const many = Array.from(
      { length: 20 },
      (_, i) => `${input.paragraphs[i % 4]} Apartado de prueba ${i + 1}.`,
    );
    const draft = composeNarrative({ ...input, paragraphs: many })!;
    expect(draft.paragraphs).toHaveLength(20);
    expect(draft.paragraphs.at(-1)).toContain("Apartado de prueba 20.");
    expect(draft.paragraphs.every((p) => !/^\d+\./.test(p))).toBe(true);
    expect(composeNarrative({ ...input, paragraphs: ["Resumen breve."] })).toBeNull();
    expect(composeNarrative({ ...input, title: "Título con carácter inválido \uFFFD" })).toBeNull();
  });
});
