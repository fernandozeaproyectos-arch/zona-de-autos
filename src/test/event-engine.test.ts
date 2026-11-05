import { describe, it, expect } from "vitest";
import {
  matchItems,
  scoreEvent,
  policySchema,
  semanticSimilarity,
  type EventItem,
  type Policy,
} from "@/features/events/engine";
import { parseSyndication } from "@/features/rss/parser";
import { normalizeEntry } from "@/features/rss/normalization";
const policy: Policy = {
  weights: { mexico: 30, novelty: 20, impact: 20, reliability: 20, diversity: 10 },
  similarityThreshold: 0.78,
  windowHours: 72,
  republicationDays: 30,
  prioritizeAt: 65,
  discardBelow: 25,
};
const now = new Date("2026-11-03T15:00:00Z");
function item(
  title: string,
  id: string,
  date: string | null = "2026-11-03T12:00:00Z",
  country = "MX",
): EventItem {
  const url = `https://example.com/${id}`,
    entry = parseSyndication(
      `<rss><channel><item><title>${title}</title><link>${url}</link>${date ? `<pubDate>${date}</pubDate>` : ""}<category>lanzamientos</category></item></channel></rss>`,
      "https://example.com/rss",
    ).items[0]!;
  return {
    id,
    url,
    sources: [
      {
        feedId: id,
        medium: "Fixture",
        host: "example.com",
        country,
        trust: 80,
        topic: "noticias",
        url,
        feedUrl: "https://example.com/rss",
        title,
        publishedAt: entry.publishedAt,
        firstSeenAt: now.toISOString(),
        normalized: normalizeEntry(entry, {
          source: {
            feedId: id,
            medium: "Fixture",
            feedUrl: "https://example.com/rss",
            itemUrl: url,
            publishedAt: date,
            observedAt: now.toISOString(),
            license: "fixture",
            feedVersion: 1,
          },
          language: "es",
          allowSummaries: false,
          summaryLimit: 0,
        }),
      },
    ],
  };
}
describe("explainable event grouping and prioritization", () => {
  it("groups bilingual paraphrases with entities, facts and dates", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a"),
      b = item("Toyota Corolla unveils Mexican 2026", "b");
    expect(semanticSimilarity(a.sources[0]!.title, b.sources[0]!.title)).toBeCloseTo(1);
    expect(matchItems(a, b, policy)).toMatchObject({
      accepted: true,
      reason: "semantic_entities_date_facts",
      modelMatches: 1,
    });
  });
  it("does not group the same brand's different models, years or event types", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a");
    for (const title of [
      "Toyota RAV4 lanzamiento México 2026",
      "Toyota Corolla lanzamiento México 2025",
      "Toyota Corolla recall México 2026",
    ])
      expect(matchItems(a, item(title, "b"), policy).accepted).toBe(false);
  });
  it("requires a known publication date and specific corroborating features", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a");
    expect(matchItems(a, item(a.sources[0]!.title, "b", null), policy).reason).toBe(
      "publication_date_missing",
    );
    expect(
      matchItems(item("Noticias sobre autos", "c"), item("Noticias sobre autos", "d"), policy)
        .accepted,
    ).toBe(false);
  });
  it("recognizes republications within the configured time limit", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a"),
      b = item(a.sources[0]!.title, "b", "2026-11-10T12:00:00Z");
    expect(matchItems(a, b, policy)).toMatchObject({ accepted: true, relation: "republication" });
    expect(
      matchItems(a, item(a.sources[0]!.title, "c", "2027-01-10T12:00:00Z"), policy).accepted,
    ).toBe(false);
  });
  it("canonical identity dominates missing date but cannot double-score a host", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a");
    expect(
      matchItems(a, { ...a, sources: [{ ...a.sources[0]!, publishedAt: null }] }, policy).accepted,
    ).toBe(true);
    const repeated = { ...a, sources: [a.sources[0]!, { ...a.sources[0]!, feedId: "other" }] };
    expect(
      scoreEvent([repeated], policy, now, new Map([["noticias", 1]]), 1, 0).basis.independentHosts,
    ).toBe(1);
  });
  it("scores Mexico and trust with auditable math and configurable weights", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a");
    const score = scoreEvent([a], policy, now, new Map([["noticias", 1]]), 2, 0);
    expect(score.total).toBe(
      Math.round(
        Object.entries(score.components).reduce(
          (s, [k, v]) => s + (v * policy.weights[k as keyof Policy["weights"]]) / 100,
          0,
        ),
      ),
    );
    expect(score.decision).toBe("prioritized");
    expect(
      scoreEvent(
        [item("Toyota Corolla lanzamiento 2026", "b", null, "US")],
        policy,
        now,
        new Map([["noticias", 1]]),
        1,
        1,
      ).total,
    ).toBeLessThan(score.total);
  });
  it("does not invent freshness for unknown/future dates and penalizes repetition", () => {
    const a = item("Toyota Corolla lanzamiento México 2026", "a", null);
    expect(scoreEvent([a], policy, now, new Map(), 1, 0).components.novelty).toBe(20);
    expect(
      scoreEvent(
        [item(a.sources[0]!.title, "b", "2027-01-01T00:00:00Z")],
        policy,
        now,
        new Map(),
        1,
        0,
      ).basis.ageHours,
    ).toBeNull();
    expect(scoreEvent([a], policy, now, new Map(), 1, 1).components.novelty).toBe(0);
  });
  it("rejects invalid weights and unordered decision thresholds", () => {
    expect(
      policySchema.safeParse({ ...policy, weights: { ...policy.weights, mexico: 31 } }).success,
    ).toBe(false);
    expect(policySchema.safeParse({ ...policy, discardBelow: 70 }).success).toBe(false);
  });
});
