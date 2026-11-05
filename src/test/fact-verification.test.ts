import { describe, it, expect } from "vitest";
import { evaluateClaim, findConflicts, sensitiveTopics } from "@/features/facts/verification";
import {
  claimSchema,
  sourceSchema,
  type ClaimInput,
  type SourceView,
} from "@/features/facts/model";
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222";
function source(id: string, patch: Partial<SourceView> = {}): SourceView {
  return {
    id,
    kind: "document",
    data: {
      medium: "Fixture",
      url: `https://example.com/${id}`,
      documentType: "reporting",
      rssField: "title",
      publishedAt: null,
      excerpt: "Potencia 140 kW. Texto literal.",
      authorized: true,
      permissionsNote: "Fixture",
      termsUrl: "https://example.com/terms",
      permissionExpiresAt: "2026-12-01T00:00:00Z",
      checkedAt: "2026-11-03T12:00:00Z",
      organizationGroup: id,
      independenceConfirmed: true,
      independenceNote: "Fixture independence reviewed",
      officialConfirmed: false,
      officialNote: "",
      allowQuotes: true,
      quoteLimit: 100,
    },
    available: true,
    reasons: [],
    text: "Potencia 140 kW. Texto literal.",
    url: `https://example.com/${id}`,
    originKey: `https://example.com/${id}`,
    publishedAt: null,
    observedAt: "2026-11-03T12:00:00Z",
    signature: id,
    ...patch,
  };
}
const claim = (patch: Partial<ClaimInput> = {}): ClaimInput => ({
  kind: "figure",
  subject: "Modelo fixture",
  predicate: "potencia",
  scope: "MX 2026",
  value: "140",
  unit: "kW",
  statement: "Potencia declarada de 140 kW",
  important: true,
  citations: [{ sourceId: a, stance: "supports" }],
  quote: null,
  ...patch,
});
describe("factual evidence and abstention primitives", () => {
  it("counts documented independence rather than hosts, URLs or syndicated copies", () => {
    const x = source(a),
      y = source(b, { text: "La potencia reportada es 140 kW." });
    expect(
      evaluateClaim(
        claim({
          citations: [
            { sourceId: a, stance: "supports" },
            { sourceId: b, stance: "supports" },
          ],
        }),
        [x, y],
      ).confidence,
    ).toBe("corroborated");
    expect(
      evaluateClaim(
        claim({
          citations: [
            { sourceId: a, stance: "supports" },
            { sourceId: b, stance: "supports" },
          ],
        }),
        [x, { ...y, originKey: x.originKey }],
      ).confidence,
    ).toBe("single_source");
    expect(
      evaluateClaim(
        claim({
          citations: [
            { sourceId: a, stance: "supports" },
            { sourceId: b, stance: "supports" },
          ],
        }),
        [x, source(b)],
      ).confidence,
    ).toBe("single_source");
  });
  it("does not count an unconfirmed independence group or unavailable evidence", () => {
    const x = source(a);
    expect(evaluateClaim(claim(), [{ ...x, available: false }]).confidence).toBe("insufficient");
    expect(
      evaluateClaim(claim(), [{ ...x, data: { ...x.data, independenceConfirmed: false } }])
        .confidence,
    ).toBe("single_source");
  });
  it("requires official specifications even with two independent newspapers", () => {
    const x = source(a),
      y = source(b, { text: "El motor declara 140 kW" });
    const c = claim({
      kind: "specification",
      citations: [
        { sourceId: a, stance: "supports" },
        { sourceId: b, stance: "supports" },
      ],
    });
    expect(evaluateClaim(c, [x, y]).issues.some((x) => x.includes("oficial"))).toBe(true);
    expect(
      evaluateClaim(c, [
        { ...x, data: { ...x.data, officialConfirmed: true, documentType: "specification" } },
        y,
      ]).issues,
    ).toEqual([]);
  });
  it("rejects unsupported numbers, partial numeric matches and missing units", () => {
    for (const text of ["Potencia 1400 kW", "Potencia 140.5 kW", "Potencia 140 hp"]) {
      expect(evaluateClaim(claim(), [source(a, { text })]).issues.length).toBeGreaterThan(0);
    }
    expect(claimSchema.safeParse(claim({ unit: "" })).success).toBe(false);
    expect(evaluateClaim(claim({ value: "150" }), [source(a)]).issues.length).toBeGreaterThan(0);
  });
  it("finds conflicts by subject/property/scope and ignores rejected assertions", () => {
    const x = { id: a, data: claim(), review: "verified" },
      y = { id: b, data: claim({ value: "150" }), review: "pending" };
    expect(findConflicts([x, y])).toHaveLength(1);
    expect(findConflicts([x, { ...y, review: "rejected" }])).toHaveLength(0);
    expect(
      findConflicts([x, { ...y, data: claim({ scope: "US 2027", value: "150" }) }]),
    ).toHaveLength(0);
    expect(
      findConflicts([
        { ...x, data: claim({ citations: [{ sourceId: a, stance: "contradicts" }] }) },
      ]),
    ).toHaveLength(1);
  });
  it("derives exact attributed quotes from bounded permitted ranges without a second text copy", () => {
    const x = source(a);
    const start = x.text.indexOf("Texto");
    const c = claim({
      kind: "quote",
      subject: "Fixture",
      statement: "",
      value: "",
      unit: "",
      quote: { sourceId: a, start, end: x.text.length },
    });
    expect(claimSchema.safeParse(c).success).toBe(true);
    expect(evaluateClaim(c, [x]).quoteText).toBe("Texto literal.");
    expect(
      evaluateClaim(c, [{ ...x, data: { ...x.data, allowQuotes: false } }]).issues.length,
    ).toBeGreaterThan(0);
    expect(claimSchema.safeParse({ ...c, statement: "Una cita copiada" }).success).toBe(false);
  });
  it("rejects malformed dates and Unicode-splitting quote ranges", () => {
    expect(claimSchema.safeParse(claim({ kind: "date", value: "2026-02-30" })).success).toBe(false);
    const c = claim({
      kind: "quote",
      statement: "",
      value: "",
      quote: { sourceId: a, start: 0, end: 1 },
    });
    expect(evaluateClaim(c, [source(a, { text: "🚗 texto" })]).issues.length).toBeGreaterThan(0);
  });
  it("marks safety, accidents, litigation and recalls conservatively", () => {
    expect(sensitiveTopics("Retiro de seguridad tras accidente y demanda judicial")).toEqual([
      "seguridad",
      "accidentes",
      "litigios",
      "retiros",
    ]);
    expect(sensitiveTopics("Toyota Corolla lanzamiento en México")).toEqual([]);
  });
  it("requires rights, official ownership evidence and separate quote limits", () => {
    const x = source(a).data;
    expect(sourceSchema.safeParse({ ...x, permissionsNote: "" }).success).toBe(false);
    expect(sourceSchema.safeParse({ ...x, officialConfirmed: true }).success).toBe(false);
    expect(sourceSchema.safeParse({ ...x, quoteLimit: 300 }).success).toBe(false);
  });
});
