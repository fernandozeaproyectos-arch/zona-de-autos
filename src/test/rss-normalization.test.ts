import { describe, it, expect } from "vitest";
import { normalizeSourceDate } from "@/features/rss/dates";
import { normalizeEntry, canonicalLanguage } from "@/features/rss/normalization";
import { parseSyndication } from "@/features/rss/parser";
import {
  assessExpandedAccess,
  unavailableExpandedAdapter,
  type ExpandedRequest,
} from "@/features/rss/expanded-access.server";
const feed = "https://feeds.example.com/rss";
const xml =
  '<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><language>es-co</language><item><title><![CDATA[Toyota  Corolla y cafe\u0301]]></title><link>https://example.com/story?utm_source=rss</link><dc:date>2026-11-03T07:00:00-05:00</dc:date><dc:creator>Ana Pérez</dc:creator><category>Tecnología</category><category>tecnología</category><description>Resumen permitido</description><content:encoded>Obra integral nunca retenida</content:encoded></item></channel></rss>';
const context = {
  source: {
    feedId: "fixture",
    medium: "Fixture",
    feedUrl: feed,
    itemUrl: "https://example.com/story",
    publishedAt: null,
    observedAt: "2026-11-03T13:00:00.000Z",
    license: "Permiso fixture",
    feedVersion: 1,
  },
  language: "en",
  allowSummaries: true,
  summaryLimit: 10,
};
describe("traceable, bounded RSS normalization", () => {
  it("keeps Atom updates separate from publication dates", () => {
    const entry = parseSyndication(
      '<feed><entry><title>Update only</title><link href="https://example.com/update"/><updated>2026-11-03T07:00:00-05:00</updated></entry></feed>',
      feed,
    ).items[0]!;
    const result = normalizeEntry(entry, context);
    expect(entry.publishedAt).toBeNull();
    expect(result.sourceDate.utc).toBeNull();
    expect(result.updatedDate.utc).toBe("2026-11-03T12:00:00.000Z");
    expect(result.facts.find((f) => f.field === "updated_at")?.source.publishedAt).toBeNull();
    expect(result.facts.some((f) => f.field === "published_at")).toBe(false);
  });
  it("converts explicit ISO and RFC offsets to UTC without guessing a timezone", () => {
    expect(normalizeSourceDate("2026-11-03T07:00:00-05:00")).toMatchObject({
      utc: "2026-11-03T12:00:00.000Z",
      offsetMinutes: -300,
      status: "valid",
    });
    expect(normalizeSourceDate("Tue, 03 Nov 2026 17:30:00 +0530").utc).toBe(
      "2026-11-03T12:00:00.000Z",
    );
    expect(normalizeSourceDate("2024-02-29T00:00:00Z").status).toBe("valid");
  });
  it("keeps missing or ambiguous dates unknown and rejects repaired calendar dates", () => {
    expect(normalizeSourceDate("").status).toBe("missing");
    for (const date of [
      "2026-11-03",
      "2026-11-03T07:00:00",
      "2026-11-03T07:00:00-00:00",
      "Tue, 03 Nov 2026 07:00:00 -0000",
    ])
      expect(normalizeSourceDate(date)).toMatchObject({ utc: null, status: "timezone_missing" });
    for (const date of [
      "2026-02-30T00:00:00Z",
      "2026-11-03T24:00:00Z",
      "2026-11-03T07:00:00+14:01",
      "yesterday",
      "Tue, 03 Nov 2026 07:00:00 PST",
    ])
      expect(normalizeSourceDate(date)).toMatchObject({ utc: null, status: "invalid" });
  });
  it("extracts RSS metadata and attaches source, URL, dates and methods to every fact", () => {
    const entry = parseSyndication(xml, feed, 100).items[0]!;
    const result = normalizeEntry(entry, context);
    expect(entry.title).toBe("Toyota Corolla y café");
    expect(result.language).toBe("es-CO");
    expect(result.authors).toEqual(["Ana Pérez"]);
    expect(
      parseSyndication(
        xml.replace(
          "<dc:creator>Ana Pérez</dc:creator>",
          "<author>private@example.com (Ana Pérez)</author>",
        ),
        feed,
      ).items[0]!.metadata!.authors,
    ).toEqual(["Ana Pérez"]);
    expect(result.tags).toHaveLength(1);
    expect(result.entities).toEqual([
      { kind: "brand", name: "Toyota" },
      { kind: "model", name: "Corolla", brand: "Toyota" },
    ]);
    expect(result.facts.find((f) => f.field === "summary")?.value).toBe("Resumen pe");
    for (const fact of result.facts)
      expect(fact.source).toMatchObject({
        feedId: "fixture",
        itemUrl: "https://example.com/story",
        publishedAt: "2026-11-03T12:00:00.000Z",
        observedAt: context.source.observedAt,
      });
    expect(JSON.stringify(result)).not.toContain("Obra integral");
  });
  it("uses Atom language/authors/categories, preserves incompleteness and bounds fields", () => {
    const entry = parseSyndication(
      '<feed xml:lang="en-US"><entry><title>Ford Mustang</title><link href="https://example.com/a"/><author><name>Pat</name><email>private@example.com</email></author><category term="Reviews"/><published>invalid</published></entry><entry><title>Missing URL</title></entry></feed>',
      feed,
    ).items[0]!;
    const result = normalizeEntry(entry, context);
    expect(result.authors).toEqual(["Pat"]);
    expect(result.tags).toEqual(["Reviews"]);
    expect(result.language).toBe("en-US");
    expect(result.warnings).toContain("date_invalid");
    expect(JSON.stringify(result)).not.toContain("private@example.com");
    expect(
      parseSyndication("<rss><channel><item><title>A</title></item></channel></rss>", feed).skipped,
    ).toBe(1);
  });
  it("never retains an unauthorized summary or asserts unmatched entities", () => {
    const entry = parseSyndication(xml.replace("Toyota  Corolla", "Corolla"), feed, 100).items[0]!;
    const result = normalizeEntry(entry, { ...context, allowSummaries: false });
    expect(result.entities).toEqual([]);
    expect(result.facts.some((f) => f.field === "summary")).toBe(false);
    expect(canonicalLanguage("es_CO")).toBe("es-CO");
    expect(canonicalLanguage("not a language")).toBeNull();
    const missing = normalizeEntry(
      {
        title: "Only title",
        url: "https://example.com/a",
        externalId: "a",
        publishedAt: null,
        summary: "",
      },
      context,
    );
    expect(missing.warnings).toContain("authors_missing");
    expect(missing.facts.find((f) => f.field === "language")?.method).toBe("feed_default");
  });
});
describe("expanded access stays closed without authorized implementation", () => {
  const now = new Date("2026-11-03T13:00:00Z");
  const request: ExpandedRequest = {
    url: "https://example.com/a",
    grant: {
      origin: "https://example.com",
      termsUrl: "https://example.com/terms",
      evidence: "Fixture permission",
      expiresAt: "2026-11-04T00:00:00Z",
      allowedPaths: ["/a"],
      allowFacts: true,
      summaryLimit: 100,
    },
    robots: {
      url: "https://example.com/a",
      userAgent: "ZonaDeAutosRSS/1.0",
      checkedAt: now.toISOString(),
      allowed: true,
    },
    paywall: "absent",
  };
  it("requires explicit current permission, exact URL scope and robots", () => {
    expect(assessExpandedAccess({ ...request, grant: null }, now)).toBe("permission_required");
    expect(assessExpandedAccess({ ...request, url: "https://example.com/other" }, now)).toBe(
      "path_not_authorized",
    );
    expect(assessExpandedAccess({ ...request, robots: null }, now)).toBe("robots_required");
    expect(
      assessExpandedAccess({ ...request, robots: { ...request.robots!, allowed: false } }, now),
    ).toBe("robots_denied");
    expect(
      assessExpandedAccess(
        { ...request, robots: { ...request.robots!, checkedAt: "2026-11-03T12:00:00Z" } },
        now,
      ),
    ).toBe("robots_required");
  });
  it("never bypasses restrictions and cannot fetch even with all evidence", async () => {
    expect(assessExpandedAccess({ ...request, paywall: "present" }, now)).toBe("restricted_access");
    expect(assessExpandedAccess({ ...request, paywall: "unknown" }, now)).toBe("restricted_access");
    expect(assessExpandedAccess(request, now)).toBe("adapter_not_configured");
    expect(assessExpandedAccess({ ...request, url: "https://127.0.0.1/a" }, now)).toBe(
      "invalid_url",
    );
    expect((await unavailableExpandedAdapter.extract({ ...request, grant: null })).status).toBe(
      "blocked",
    );
  });
});
