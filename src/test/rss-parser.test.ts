import { describe, it, expect } from "vitest";
import { parseSyndication, parseCsv, parseOpml, canonicalUrl } from "@/features/rss/parser";
import { feedInput, normalizeFeedUrl } from "@/features/rss/model";
const base = "https://feeds.example.com/rss";
describe("RSS/Atom metadata and safe imports", () => {
  it("reads RSS metadata, preserves source dates and only permitted summaries", () => {
    const xml =
      '<rss version="2.0"><channel><title>Fixture</title><item><guid isPermaLink="false">one</guid><title><![CDATA[Title <b>one</b>]]></title><link>https://example.com/story?utm_source=fixture</link><pubDate>Tue, 03 Nov 2026 12:00:00 GMT</pubDate><description><![CDATA[<p>Allowed summary <script>not retained</script> text.</p>]]></description><content:encoded>Never copy full content</content:encoded></item></channel></rss>';
    const first = parseSyndication(xml, base, 20);
    expect(first.items[0]).toMatchObject({
      title: "Title one",
      url: "https://example.com/story",
      externalId: "one",
      publishedAt: "2026-11-03T12:00:00.000Z",
    });
    expect(first.items[0]?.summary).toBe("Allowed summary text");
    expect(parseSyndication(xml, base, 0).items[0]?.summary).toBe("");
  });
  it("reads Atom alternate links with XML entity decoding and unknown dates stay null", () => {
    const xml =
      '<feed xmlns="http://www.w3.org/2005/Atom"><title>Fixture</title><entry><id>urn:one</id><title>Atom title</title><link rel="self" href="https://example.com/self"/><link rel="alternate" href="https://example.com/article?a=1&amp;b=2"/><updated>invalid date</updated><summary>Permitted abstract</summary></entry></feed>';
    const result = parseSyndication(xml, base, 100);
    expect(result.items[0]).toMatchObject({
      externalId: "urn:one",
      url: "https://example.com/article?a=1&b=2",
      publishedAt: null,
      summary: "Permitted abstract",
    });
  });
  it("rejects entities, oversized input, malformed XML and skips unsafe entry links", () => {
    expect(() =>
      parseSyndication('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///fixture">]><rss/>', base),
    ).toThrow("UNSAFE_XML");
    expect(() => parseSyndication("x".repeat(2 * 1024 * 1024 + 1), base)).toThrow("BODY_TOO_LARGE");
    expect(() => parseSyndication("<rss><channel>", base)).toThrow("INVALID_XML");
    const result = parseSyndication(
      "<rss><channel><item><title>Unsafe</title><link>javascript:alert(1)</link></item></channel></rss>",
      base,
    );
    expect(result.items).toHaveLength(0);
    expect(result.skipped).toBe(1);
  });
  it("normalizes tracking URLs and refuses secret/private feed targets", () => {
    expect(canonicalUrl("https://example.com/a?utm_campaign=x&z=2&a=1#fragment", base)).toBe(
      "https://example.com/a?a=1&z=2",
    );
    expect(normalizeFeedUrl("https://example.com/feed?utm_source=x")).toBe(
      "https://example.com/feed",
    );
    for (const url of [
      "http://example.com/feed",
      "https://localhost/feed",
      "https://127.0.0.1/feed",
      "https://[::1]/feed",
      "https://example.com:444/feed",
      "https://user:secret@example.com/feed",
      "https://example.com/feed?token=fixture",
    ])
      expect(() => normalizeFeedUrl(url)).toThrow();
  });
  it("parses quoted CSV without granting import authorization", () => {
    const rows = parseCsv(
      'url,medium,license\r\nhttps://example.com/rss,"Example, Media","Quoted ""fixture"" license"\r\n',
    );
    expect(rows[0]).toMatchObject({
      medium: "Example, Media",
      license: 'Quoted "fixture" license',
    });
    expect(() => parseCsv("url,medium,authorized\nhttps://example.com/rss,Fixture,true")).toThrow(
      "INVALID_CSV",
    );
    expect(() => parseCsv('url,medium\nhttps://example.com/rss,"unfinished')).toThrow(
      "INVALID_CSV",
    );
  });
  it("imports nested OPML links as data only and rejects DTD", () => {
    const rows = parseOpml(
      '<opml version="2.0"><body><outline text="Group"><outline title="Fixture publisher" type="rss" xmlUrl="https://example.com/rss?a=1&amp;b=2"/></outline></body></opml>',
    );
    expect(rows[0]).toMatchObject({
      url: "https://example.com/rss?a=1&b=2",
      medium: "Fixture publisher",
    });
    expect(() => parseOpml("<!DOCTYPE opml><opml/>")).toThrow("UNSAFE_XML");
  });
  it("cannot activate a feed or retain summaries without explicit evidence and permission", () => {
    const initial = {
      url: base,
      medium: "Fixture",
      kind: "other",
      language: "es",
      country: "CO",
      categoryId: "11111111-1111-4111-8111-111111111111",
      license: "Pending",
      authorizationNote: "",
      authorized: false,
      allowSummaries: false,
      summaryLimit: 0,
      trust: 50,
      state: "pending",
      frequencyMinutes: 30,
      priority: 50,
    };
    expect(feedInput.safeParse(initial).success).toBe(true);
    expect(feedInput.safeParse({ ...initial, state: "active" }).success).toBe(false);
    expect(
      feedInput.safeParse({ ...initial, allowSummaries: true, summaryLimit: 50 }).success,
    ).toBe(false);
  });
});
