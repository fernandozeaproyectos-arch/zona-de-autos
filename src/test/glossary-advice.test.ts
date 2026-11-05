import { describe, it, expect } from "vitest";
import { analyzeGlossary, assessAlternative } from "@/features/glossary/advice";
import {
  analysisSchema,
  termSchema,
  type Term,
  type Alternative,
  type AnalysisInput,
} from "@/features/glossary/model";
const alternative: Alternative = {
  term: "no obstante",
  meaning: "contrast",
  contexts: ["general", "comparison"],
  forbiddenContexts: ["safety"],
  explanation: "Conserva contraste; revisar el matiz de la oración.",
};
const term: Term = {
  lemma: "sin embargo",
  definition: "Conector de contraste.",
  category: "connectors",
  meaning: "contrast",
  synonyms: [alternative],
  examples: ["Es pequeño; sin embargo, ofrece espacio."],
  forbiddenContexts: [],
  technicalLevel: "basic",
  region: "MX",
  protected: false,
};
const input = (text: string, patch: Partial<AnalysisInput> = {}): AnalysisInput => ({
  text,
  context: "general",
  region: "MX",
  origin: "own_draft",
  protectedRanges: [],
  ...patch,
});
const analyze = (text: string, t = term, patch: Partial<AnalysisInput> = {}) =>
  analyzeGlossary(
    input(text, patch),
    [{ id: "fixture", revisionId: "revision-fixture", data: t }],
    "guide-fixture",
  );
describe("contextual glossary is advice, not semantic rewriting", () => {
  it("offers approved contextual alternatives without changing a byte of input", () => {
    const text = "es pequeño; sin embargo, tiene espacio.";
    const r = analyze(text);
    expect(r.text).toBe(text);
    expect(r.changed).toBe(false);
    expect(r.suggestions).toHaveLength(1);
    expect(r.suggestions[0]).toMatchObject({
      alternative: "no obstante",
      reviewRequired: true,
      revisionId: "revision-fixture",
    });
    expect(text.slice(r.suggestions[0]!.start, r.suggestions[0]!.end)).toBe("sin embargo");
  });
  it("blocks contrast→causality and undefined semantic roles", () => {
    expect(
      assessAlternative(
        term,
        { ...alternative, term: "por tanto", meaning: "consequence" },
        input(""),
      ),
    ).toContain("semántica");
    expect(
      assessAlternative(
        { ...term, meaning: "other" },
        { ...alternative, meaning: "other" },
        input(""),
      ),
    ).not.toBeNull();
  });
  it("never exchanges mechanics, electrification or other technical concepts even if misconfigured", () => {
    for (const [lemma, replacement, category] of [
      ["par", "potencia", "mechanics"],
      ["motor térmico", "motor eléctrico", "electrification"],
      ["conector", "cargador", "technology"],
    ] as const) {
      const t = { ...term, lemma, category, synonyms: [{ ...alternative, term: replacement }] };
      expect(analyze(lemma, t).suggestions).toEqual([]);
    }
  });
  it("preserves units and figures even when a dictionary classifies them as connectors", () => {
    for (const lemma of ["kW", "km/h", "140"]) {
      const t = {
        ...term,
        lemma,
        synonyms: [{ ...alternative, term: lemma === "140" ? "150" : "CV" }],
      };
      expect(analyze(lemma, t).suggestions).toEqual([]);
    }
    expect(assessAlternative(term, { ...alternative, term: "140" }, input(""))).not.toBeNull();
  });
  it("protects literal attributed quotes, including unbalanced quotes", () => {
    for (const text of [
      "dijo «sin embargo»",
      "dijo “sin embargo”",
      'dijo "sin embargo"',
      "dijo 'sin embargo'",
      "dijo “sin embargo",
    ]) {
      const r = analyze(text);
      expect(r.suggestions).toEqual([]);
      expect(r.text).toBe(text);
    }
  });
  it("protects proper names, explicit factual spans and conservatively capitalized tokens", () => {
    for (const lemma of ["Tesla", "tesla", "Corolla"]) {
      expect(analyze(lemma, { ...term, lemma }).suggestions).toEqual([]);
    }
    expect(
      analyze("sin embargo", term, { protectedRanges: [{ start: 0, end: 11, kind: "fact" }] })
        .suggestions,
    ).toEqual([]);
    expect(analyze("Sin embargo").suggestions).toEqual([]);
  });
  it("uses region and prohibited phrases rather than universal synonym lists", () => {
    const t = {
      ...term,
      lemma: "carro",
      category: "mexican" as const,
      meaning: "vehicle_generic" as const,
      forbiddenContexts: ["carro de combate"],
      synonyms: [{ ...alternative, term: "auto", meaning: "vehicle_generic" as const }],
    };
    expect(analyze("carro", t).suggestions).toHaveLength(1);
    expect(analyze("carro de combate", t).suggestions).toEqual([]);
    expect(analyze("carro", { ...t, region: "ES" }).suggestions).toEqual([]);
  });
  it("does not strengthen attribution or manufacture certainty", () => {
    const t = {
      ...term,
      lemma: "dijo",
      category: "attribution" as const,
      meaning: "attribution_neutral" as const,
    };
    expect(
      assessAlternative(
        t,
        { ...alternative, term: "confirmó", meaning: "attribution_neutral" },
        input("", { context: "attribution" }),
      ),
    ).not.toBeNull();
    expect(
      assessAlternative(
        t,
        {
          ...alternative,
          term: "indicó",
          meaning: "attribution_neutral",
          contexts: ["attribution"],
        },
        input("", { context: "attribution" }),
      ),
    ).toBeNull();
  });
  it("abstains for borrowed text, unknown rights and sensitive/technical contexts", () => {
    for (const origin of ["third_party", "unknown"] as const)
      expect(analyze("sin embargo", term, { origin }).suggestions).toEqual([]);
    for (const context of [
      "safety",
      "accident",
      "litigation",
      "recall",
      "quote",
      "specification",
    ] as const)
      expect(analyze("sin embargo", term, { context }).suggestions).toEqual([]);
  });
  it("flags prohibited wording without modifying an attributed quotation", () => {
    const t = { ...term, lemma: "revolucionario", category: "prohibited" as const, synonyms: [] };
    const r = analyze("dijo «revolucionario»", t);
    expect(r.issues[0]).toMatchObject({ protected: true });
    expect(r.changed).toBe(false);
    expect(r.suggestions).toEqual([]);
  });
  it("validates protected offsets and prohibits rewrite alternatives for banned phrases", () => {
    expect(
      analysisSchema.safeParse(
        input("abc", { protectedRanges: [{ start: 0, end: 4, kind: "quote" }] }),
      ).success,
    ).toBe(false);
    expect(termSchema.safeParse({ ...term, category: "prohibited" }).success).toBe(false);
  });
});
