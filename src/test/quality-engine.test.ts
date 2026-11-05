import { describe, it, expect } from "vitest";
import {
  evaluateQuality,
  articleText,
  overlap,
  type QualityInput,
} from "@/features/quality/engine";
import type { ArticleDocument } from "@/features/cms/model";
const id = "11111111-1111-4111-8111-111111111111";
const policy = {
  verificationBelow: 85,
  duplicateMinWords: 60,
  similarityAlert: 0.8,
  overlapAlert: 0.65,
};
const long = Array.from({ length: 85 }, (_, i) => `palabra${i}`).join(" ");
const doc: ArticleDocument = {
  title: "Una revisión editorial de información automotriz",
  slug: "revision-editorial",
  excerpt:
    "Resumen original para una prueba de control editorial con fuentes registradas y revisión humana explícita.",
  authorId: id,
  categoryId: id,
  tagIds: [],
  sourceIds: [id],
  blocks: [{ type: "paragraph", text: long }],
};
function input(patch: Partial<QualityInput> = {}): QualityInput {
  return {
    document: doc,
    sources: [
      {
        id,
        title: "Fuente",
        url: "https://example.com",
        license: "Permiso documentado",
        verified: true,
      },
    ],
    media: [],
    candidates: [],
    candidateCount: 0,
    snippets: [],
    snippetCount: 0,
    facts: null,
    ...patch,
  };
}
describe("explainable quality: confirmed checks are distinct from heuristic alerts", () => {
  it("blocks impossible dates and missing attribution, not vague suspicions", () => {
    const result = evaluateQuality(
      input({
        document: {
          ...doc,
          blocks: [
            { type: "paragraph", text: "Fecha 2026-02-30" },
            { type: "quote", text: "Declaración", attribution: "" },
          ],
        },
      }),
      policy,
    );
    expect(result.findings.filter((f) => f.severity === "error").map((f) => f.code)).toEqual([
      "QUOTE_UNATTRIBUTED",
      "INVALID_DATE",
    ]);
    expect(result.requiresVerification).toBe(true);
  });
  it("checks source authorization and image rights/alt fields", () => {
    const result = evaluateQuality(
      input({
        document: { ...doc, coverMediaId: id },
        sources: [{ ...input().sources[0]!, verified: false }],
        media: [
          {
            id,
            url: "https://example.com/a.jpg",
            alt: "",
            license: "pendiente",
            attribution: "",
            mime_type: "image/jpeg",
          },
        ],
      }),
      policy,
    );
    expect(result.findings.filter((f) => f.severity === "error").map((f) => f.code)).toEqual([
      "SOURCE_NOT_VERIFIED",
      "MEDIA_RIGHTS_MISSING",
      "MEDIA_ALT_MISSING",
    ]);
  });
  it("distinguishes exact local duplicates from similarity and apparent source copying", () => {
    const text = articleText(doc, false);
    const exact = evaluateQuality(
      input({ candidates: [{ id: "other", revisionId: "r", text }], candidateCount: 1 }),
      policy,
    );
    expect(
      exact.findings.some((f) => f.code === "EXACT_LOCAL_DUPLICATE" && f.severity === "error"),
    ).toBe(true);
    const apparent = evaluateQuality(
      input({ snippets: [{ id: "feed:item", text: long }], snippetCount: 1 }),
      policy,
    );
    expect(apparent.findings.find((f) => f.code === "APPARENT_COPY")?.severity).toBe("alert");
    expect(apparent.coverage.externalPlagiarism).toBe(false);
  });
  it("never labels short shared boilerplate as a confirmed duplicate", () => {
    const d = { ...doc, blocks: [{ type: "paragraph" as const, text: "Texto breve" }] };
    const result = evaluateQuality(
      input({
        document: d,
        candidates: [{ id: "other", revisionId: "r", text: articleText(d, false) }],
        candidateCount: 1,
      }),
      policy,
    );
    expect(result.findings.some((f) => f.code === "EXACT_LOCAL_DUPLICATE")).toBe(false);
  });
  it("requires currently supported figures and exact attributed quotations in linked facts", () => {
    const result = evaluateQuality(
      input({
        document: {
          ...doc,
          blocks: [
            { type: "paragraph", text: "Potencia 150 kW" },
            { type: "quote", text: "Texto modificado", attribution: "Vocero" },
          ],
        },
        facts: {
          allowed: true,
          inputHash: "h",
          subjects: ["Modelo"],
          numbers: [{ value: "140", unit: "kW" }],
          quotes: [{ text: "Texto literal", attribution: "Vocero" }],
          reasons: [],
        },
      }),
      policy,
    );
    expect(
      result.findings.some((f) => f.code === "UNSUPPORTED_FIGURE" && f.severity === "error"),
    ).toBe(true);
    expect(result.findings.some((f) => f.code === "QUOTE_DIFFERS_FROM_EVIDENCE")).toBe(true);
  });
  it("a factual card that abstains is a publication blocker", () => {
    const result = evaluateQuality(
      input({
        facts: {
          allowed: false,
          inputHash: "h",
          subjects: [],
          numbers: [],
          quotes: [],
          reasons: ["Contradicción"],
        },
      }),
      policy,
    );
    expect(result.findings.find((f) => f.code === "FACT_CARD_BLOCKED")?.severity).toBe("error");
  });
  it("explains scores, coverage limits and SEO signals without claiming external verification", () => {
    const result = evaluateQuality(input({ candidateCount: 300 }), policy);
    expect(result.findings.some((f) => f.code === "PARTIAL_COVERAGE")).toBe(true);
    expect(result.score).toBe(
      Math.round(Object.values(result.components).reduce((a, b) => a + b) / 5),
    );
    expect(result.findings.find((f) => f.code === "EXTERNAL_CHECK_UNAVAILABLE")?.severity).toBe(
      "alert",
    );
    expect(overlap(long, long)).toBe(1);
  });
  it("detects sensitive topics for mandatory explicit human review", () => {
    const result = evaluateQuality(
      input({ document: { ...doc, title: "Retiro de seguridad tras accidente y litigio" } }),
      policy,
    );
    expect(result.risks).toEqual(["seguridad", "accidentes", "litigios", "retiros"]);
  });
});
