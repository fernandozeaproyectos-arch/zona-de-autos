import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
vi.mock("./rss-fetch.server", () => ({ sourceFetch: vi.fn() }));
import { sourceFetch } from "./rss-fetch.server";
import {
  feedEntries,
  ingestRss,
  canonicalSourceUrl,
  rssFailureCode,
  rotateRssSources,
} from "./rss-engine.server";
const settings = { NEWS_RSS_ENABLED: "true", NEWS_RSS_ALLOWED_HOSTS: "source.example" };
const now = new Date("2026-11-17T14:00:00Z");
function fakeDb({
  busy = false,
  duplicate = false,
  fail = false,
  factsDuplicate = false,
  publishedCount = 0,
} = {}) {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const rpc = vi
    .fn()
    .mockImplementation((name: string) =>
      Promise.resolve({ data: name === "claim_portal_ingestion" ? !busy : null, error: null }),
    );
  const headQuery = {
    eq: () => headQuery,
    like: () => headQuery,
    gte: () => headQuery,
    lt: () => Promise.resolve({ count: publishedCount, error: null }),
  };
  const sourceIn = vi.fn().mockResolvedValue({
    data: [{ id: 1, name: "Fuente de prueba", url: "https://source.example/rss" }],
    error: null,
  });
  const from = vi.fn().mockImplementation((table: string) => ({
    select: (_columns: string, options?: { head?: boolean }) =>
      options?.head
        ? headQuery
        : {
            in: sourceIn,
            eq: (field: string) =>
              table === "sources"
                ? Promise.resolve({
                    data: [{ id: 1, name: "Fuente de prueba", url: "https://source.example/rss" }],
                    error: fail ? {} : null,
                  })
                : {
                    limit: () =>
                      Promise.resolve({
                        data: duplicate || (factsDuplicate && field === "guid") ? [{ id: 9 }] : [],
                        error: null,
                      }),
                  },
          },
    insert,
  }));
  return { db: { from, rpc } as unknown as SupabaseClient<Database>, rpc, from, insert, sourceIn };
}
beforeEach(() => vi.clearAllMocks());
describe("scheduled RSS safety", () => {
  it("does not contact sources or database while disabled", async () => {
    const { db, from } = fakeDb();
    expect((await ingestRss(db, {}, now)).skipped).toBe("disabled");
    expect(from).not.toHaveBeenCalled();
    expect(sourceFetch).not.toHaveBeenCalled();
  });
  it("runs overnight, before 08:00 and after 20:00 without a time-window skip", async () => {
    for (const date of ["2026-11-18T05:00:00Z", "2026-11-18T10:00:00Z", "2026-11-18T02:00:00Z"]) {
      const { db, rpc } = fakeDb({ busy: true });
      expect((await ingestRss(db, settings, new Date(date))).skipped).toBe("busy");
      expect(rpc).toHaveBeenCalledWith("claim_portal_ingestion");
    }
  });
  it("does not fetch sources after five publications in the current five-minute window", async () => {
    const { db, rpc, insert } = fakeDb({ publishedCount: 5 });
    expect((await ingestRss(db, settings, now)).skipped).toBe("edition_full");
    expect(sourceFetch).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenLastCalledWith("release_portal_ingestion");
  });
  it("requires approved feed hosts and prevents simultaneous runs", async () => {
    const { db, rpc } = fakeDb({ busy: true });
    expect((await ingestRss(db, settings, now)).skipped).toBe("busy");
    expect(rpc).toHaveBeenCalledTimes(1);
    await expect(ingestRss(db, { NEWS_RSS_ENABLED: "true" }, now)).rejects.toThrow("allowlist");
  });
  it("releases the lock on a backend error", async () => {
    const { db, rpc } = fakeDb({ fail: true });
    await expect(ingestRss(db, settings, now)).rejects.toThrow("sources_unavailable");
    expect(rpc).toHaveBeenLastCalledWith("release_portal_ingestion");
  });
  it("skips duplicates before downloading the story or writing data", async () => {
    const { db, insert } = fakeDb({ duplicate: true });
    vi.mocked(sourceFetch).mockResolvedValue({
      body: Buffer.from(
        "<rss><channel><item><title>Nueva camioneta llega a México</title><link>https://source.example/car</link><pubDate>Tue, 17 Nov 2026 13:00:00 GMT</pubDate></item></channel></rss>",
      ),
      contentType: "application/rss+xml",
    });
    const result = await ingestRss(db, settings, now);
    expect(result.duplicates).toBe(1);
    expect(sourceFetch).toHaveBeenCalledTimes(1);
    expect(insert).not.toHaveBeenCalled();
  });
  it("isolates feed failures and never publishes an incomplete summary", async () => {
    const { db, insert } = fakeDb();
    vi.mocked(sourceFetch).mockRejectedValue(new Error("timeout"));
    expect((await ingestRss(db, settings, now)).errors).toBe(1);
    expect(insert).not.toHaveBeenCalled();
  });
  it("composes evidence-based news and retains original media and cover", async () => {
    const { db, insert } = fakeDb();
    const details = [
      "El Nissan Kicks llega a México con un precio inicial de 550.000 pesos mexicanos.",
      "El Nissan Kicks entrega 180 hp.",
      "El Nissan Kicks tiene un par motor de 250 Nm.",
      "El Nissan Kicks ofrece una autonomía de hasta 500 km en ciclo WLTP.",
    ];
    const blocks = details.map(
      (detail) =>
        `${detail} La información describe las características del vehículo y su disponibilidad en el mercado mexicano. Los detalles de la presentación proceden de la publicación de origen y se conservan sin modificar nombres, cifras, unidades o referencias de mercado. La información adicional explica las características de la camioneta presentada por el fabricante.`,
    );
    const html = `<html lang="es-MX"><head><meta property="og:image" content="https://cdn.example/cover.jpg"></head><body><h1>Nissan Kicks llega a México</h1><article>${blocks.map((p) => `<p>${p}</p>`).join("")}<img src="https://cdn.example/interior.jpg"><iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe></article></body></html>`;
    vi.mocked(sourceFetch).mockImplementation(async (url) =>
      url.endsWith("/rss")
        ? {
            body: Buffer.from(
              "<rss><channel><item><title>Nueva camioneta llega a México</title><link>https://source.example/car</link><pubDate>Tue, 17 Nov 2026 13:00:00 GMT</pubDate></item></channel></rss>",
            ),
            contentType: "application/rss+xml",
          }
        : url.endsWith("/car")
          ? { body: Buffer.from(html), contentType: "text/html" }
          : { body: Buffer.alloc(20000), contentType: "image/jpeg" },
    );
    const result = await ingestRss(db, settings, now);
    expect(result.published).toBe(1);
    const duplicateFacts = fakeDb({ factsDuplicate: true });
    expect((await ingestRss(duplicateFacts.db, settings, now)).duplicates).toBe(1);
    expect(duplicateFacts.insert).not.toHaveBeenCalled();
    const scoped = fakeDb();
    expect(
      (await ingestRss(scoped.db, settings, now, { sourceIds: [1], maxPublications: 1 })).published,
    ).toBe(1);
    expect(scoped.sourceIn).toHaveBeenCalledWith("id", [1]);
    const inserted = insert.mock.calls[0]?.[0];
    expect(inserted.summary_es).toBe(JSON.parse(inserted.body_es).paragraphs[0]);
    expect(inserted.title_es).toContain("Nissan Kicks");
    expect(JSON.parse(inserted.body_es).editorial.method).toBe("narrative-glossary");
    expect(JSON.parse(inserted.body_es).editorial.version).toBe(2);
    expect(JSON.parse(inserted.body_es).paragraphs).toHaveLength(blocks.length);
    expect(inserted.guid).toMatch(/^rss-editorial-v1:/);
    expect(JSON.parse(inserted.body_es).editorial.facts).toHaveLength(4);
    expect(JSON.parse(inserted.body_es).paragraphs.join(" ")).toContain("550.000 pesos mexicanos");
    expect(JSON.parse(inserted.body_es)).toMatchObject({
      media: [
        { type: "image", url: "https://cdn.example/interior.jpg" },
        { type: "embed", url: "https://www.youtube-nocookie.com/embed/abcdefghijk" },
      ],
    });
    const standardFetch = vi.mocked(sourceFetch).getMockImplementation()!;
    vi.mocked(sourceFetch).mockImplementation(async (...args) => {
      const value = await standardFetch(...args);
      if (args[0].endsWith("/rss"))
        return {
          ...value,
          body: Buffer.from(
            value.body
              .toString("utf8")
              .replace(
                "</item>",
                '<enclosure url="https://cdn.example/feed-cover.jpg" type="image/jpeg"/></item>',
              ),
          ),
        };
      if (args[0].endsWith("/cover.jpg"))
        return { body: Buffer.alloc(20000), contentType: "text/html" };
      return value;
    });
    const fallback = fakeDb();
    expect((await ingestRss(fallback.db, settings, now)).published).toBe(1);
    expect(fallback.insert.mock.calls[0]?.[0].image_path).toBe(
      "https://cdn.example/feed-cover.jpg",
    );
  });
  it("rotates discovery within Mexican and international feeds without changing article eligibility", () => {
    const sources = [
      { id: 1, url: "https://one.com.mx/rss" },
      { id: 2, url: "https://two.com.mx/rss" },
      { id: 3, url: "https://three.com/rss" },
      { id: 4, url: "https://four.com/rss" },
    ];
    expect(rotateRssSources(sources, 0).map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(rotateRssSources(sources, 1).map((item) => item.id)).toEqual([2, 1, 4, 3]);
    expect(rotateRssSources([], 1)).toEqual([]);
  });
  it("reads image enclosures without accepting video enclosures as covers", () => {
    const parsed = feedEntries(
      '<rss><channel><item><title>Nuevo auto en México</title><link>https://source.example/car</link><enclosure url="https://cdn.example/photo.jpg" type="image/jpeg"/><media:content url="https://cdn.example/film.mp4" medium="video"/></item></channel></rss>',
    );
    expect(parsed[0]?.images).toEqual(["https://cdn.example/photo.jpg"]);
  });
  it("reads RSS and Atom, rejects entities and preserves URL path casing", () => {
    expect(
      feedEntries(
        '<feed><entry><title>Auto nuevo en México</title><link rel="alternate" href="https://source.example/Case"/></entry></feed>',
      )[0]?.url,
    ).toBe("https://source.example/Case");
    expect(() =>
      feedEntries('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><rss/>'),
    ).toThrow();
    expect(canonicalSourceUrl("https://source.example/Case?utm_source=a&edition=MX#part")).toBe(
      "https://source.example/Case?edition=MX",
    );
  });
});

it("reports only safe source failure categories without credential-bearing messages", () => {
  expect(rssFailureCode(new Error("source_http_403"))).toBe("source_http_403");
  expect(rssFailureCode(new Error("[unenv] dns.lookup is not implemented"))).toBe(
    "runtime_unsupported",
  );
  expect(rssFailureCode(new Error("secret-value https://internal.example/private"))).toBe(
    "source_unavailable",
  );
});

it("attempts all 50 selected sources with bounded concurrent fetching and complete diagnostics", async () => {
  const { db, sourceIn, insert } = fakeDb();
  const sources = Array.from({ length: 50 }, (_, index) => ({
    id: index + 1,
    name: `Source ${index + 1}`,
    url: `https://source.example/feed/${index + 1}`,
  }));
  sourceIn.mockResolvedValue({ data: sources, error: null });
  let concurrent = 0,
    peak = 0;
  vi.mocked(sourceFetch).mockImplementation(async () => {
    concurrent++;
    peak = Math.max(peak, concurrent);
    await new Promise((resolve) => setTimeout(resolve, 1));
    concurrent--;
    throw new Error("source_http_404");
  });
  const result = await ingestRss(db, settings, now, {
    sourceIds: sources.map((s) => s.id),
    maxPublications: 1,
  });
  expect(result.sourcesRequested).toBe(50);
  expect(result.sourcesAttempted).toBe(50);
  expect(result.failures).toHaveLength(50);
  expect(peak).toBeLessThanOrEqual(6);
  expect(insert).not.toHaveBeenCalled();
});

it("discovers an advertised feed before deduplicating articles", async () => {
  const { db, insert } = fakeDb({ duplicate: true });
  vi.mocked(sourceFetch).mockImplementation(async (url) =>
    url.endsWith("/rss")
      ? {
          body: Buffer.from(
            '<html><head><link rel="alternate" type="application/rss+xml" href="/actual-feed"></head></html>',
          ),
          contentType: "text/html",
        }
      : {
          body: Buffer.from(
            "<rss><channel><item><title>Nueva camioneta llega a México</title><link>https://source.example/car</link></item></channel></rss>",
          ),
          contentType: "application/rss+xml",
        },
  );
  const result = await ingestRss(db, settings, now);
  expect(result.sources).toBe(1);
  expect(result.duplicates).toBe(1);
  expect(sourceFetch).toHaveBeenCalledWith("https://source.example/actual-feed");
  expect(insert).not.toHaveBeenCalled();
});

it("publishes up to five complete stories per five-minute window, respecting publications already counted", async () => {
  const feed = `<rss><channel>${Array.from(
    { length: 6 },
    (_, i) =>
      `<item><title>Nueva camioneta ${i} llega a México</title><link>https://source.example/story-${i}</link><pubDate>Tue, 17 Nov 2026 13:00:0${i} GMT</pubDate></item>`,
  ).join("")}</channel></rss>`;
  vi.mocked(sourceFetch).mockImplementation(async (url) => {
    if (url.endsWith("/rss"))
      return { body: Buffer.from(feed), contentType: "application/rss+xml" };
    if (url.endsWith(".jpg")) return { body: Buffer.alloc(20000), contentType: "image/jpeg" };
    const id = Number(url.split("story-")[1]);
    const paragraph = `La nueva camioneta ${id} llega a México tras la presentación oficial del fabricante. El lanzamiento incorpora cambios en el diseño del vehículo y en su equipamiento para el mercado mexicano. El comunicado describe las características de esta propuesta automotriz y detalla su disponibilidad, sin anunciar precios adicionales ni condiciones diferentes a las incluidas en la información de origen.`;
    return {
      body: Buffer.from(
        `<html lang="es"><head><meta property="og:image" content="https://source.example/cover.jpg"></head><body><h1>Nueva camioneta ${id} llega a México</h1><article>${Array.from({ length: 4 }, (_, n) => `<p>Detalle ${n + 1}. ${paragraph}</p>`).join("")}</article></body></html>`,
      ),
      contentType: "text/html",
    };
  });
  for (const [publishedCount, expected] of [
    [0, 5],
    [3, 2],
  ] as const) {
    const { db, insert } = fakeDb({ publishedCount });
    const result = await ingestRss(db, settings, now, { maxPublications: 5 });
    expect(result.published).toBe(expected);
    expect(insert).toHaveBeenCalledTimes(expected);
    const inserted = insert.mock.calls.map((call) => call[0]);
    expect(new Set(inserted.map((row) => row.guid)).size).toBe(expected);
    // Among equally relevant stories, the newest source timestamp is considered first.
    expect(inserted[0].url).toBe("https://source.example/story-5");
  }
});

it("traces lock acquisition and release even when catalog lookup fails", async () => {
  const { createRssTrace } = await import("./rss-trace.server");
  const records: Array<Record<string, unknown>> = [];
  const trace = createRssTrace(undefined, (line) => records.push(JSON.parse(line)));
  const { db } = fakeDb({ fail: true });
  await expect(ingestRss(db, settings, now, { trace })).rejects.toThrow("sources_unavailable");
  expect(records).toContainEqual(
    expect.objectContaining({ event: "stage_end", stage: "lock_claim" }),
  );
  expect(records).toContainEqual(
    expect.objectContaining({ event: "stage_end", stage: "source_catalog" }),
  );
  expect(records).toContainEqual(
    expect.objectContaining({ event: "stage_end", stage: "lock_release" }),
  );
});

it("reaches a valid story in the next edition after fifteen earlier candidates were rejected", async () => {
  const { planRssCandidates } = await import("./rss-candidates");
  const { rssPublicationWindow } = await import("./rss-cadence");
  const items = Array.from({ length: 30 }, (_, id) => ({
    id,
    url: `https://source.example/story-${String(id).padStart(2, "0")}`,
  }));
  const edition = rssPublicationWindow(now.getTime()).edition;
  const firstBatch = new Set(
    planRssCandidates(
      items,
      edition,
      () => 100,
      (x) => x.url,
    )
      .slice(0, 15)
      .map((x) => x.url),
  );
  const valid = planRssCandidates(
    items,
    edition + 1,
    () => 100,
    (x) => x.url,
  )
    .slice(0, 15)
    .find((x) => !firstBatch.has(x.url))!;
  expect(valid).toBeDefined();
  const feed = `<rss><channel>${items.map((item) => `<item><title>Nueva camioneta ${item.id} llega a México</title><link>${item.url}</link><pubDate>Tue, 17 Nov 2026 13:00:00 GMT</pubDate></item>`).join("")}</channel></rss>`;
  vi.mocked(sourceFetch).mockImplementation(async (url) => {
    if (url.endsWith("/rss"))
      return { body: Buffer.from(feed), contentType: "application/rss+xml" };
    if (url.endsWith(".jpg")) return { body: Buffer.alloc(20000), contentType: "image/jpeg" };
    if (url !== valid.url)
      return {
        body: Buffer.from('<html lang="es"><h1>Una noticia sin contenido suficiente</h1></html>'),
        contentType: "text/html",
      };
    const paragraph =
      "La nueva camioneta llega a México después de su presentación oficial. El fabricante ha comunicado las características del vehículo para el mercado mexicano y detalla su equipamiento. La información del lanzamiento describe los cambios de la carrocería y las opciones de la nueva generación sin introducir datos que no figuran en el comunicado original de la marca.";
    return {
      body: Buffer.from(
        `<html lang="es"><head><meta property="og:image" content="https://source.example/cover.jpg"></head><body><h1>Nueva camioneta llega a México</h1><article>${Array.from({ length: 4 }, (_, i) => `<p>Detalle ${i + 1}. ${paragraph}</p>`).join("")}</article></body></html>`,
      ),
      contentType: "text/html",
    };
  });
  const first = fakeDb();
  const firstResult = await ingestRss(first.db, settings, now, { maxPublications: 1 });
  expect(firstResult.published).toBe(0);
  expect(firstResult.articleAttempts).toBe(15);
  expect(firstResult.skipped).toBe("candidate_batch_limit");
  const next = fakeDb();
  const nextResult = await ingestRss(next.db, settings, new Date(now.getTime() + 300000), {
    maxPublications: 1,
  });
  expect(nextResult.published).toBe(1);
  expect(next.insert.mock.calls[0]?.[0].url).toBe(valid.url);
});

it("publishes a five-day-old source article with today's portal date while preserving the original", async () => {
  const sourceDate = new Date(now.getTime() - 5 * 86400000);
  const { db, insert } = fakeDb();
  vi.mocked(sourceFetch).mockImplementation(async (url) => {
    if (url.endsWith("/rss"))
      return {
        body: Buffer.from(
          `<rss><channel><item><title>Nueva camioneta llega a México</title><link>https://source.example/recent</link><pubDate>${sourceDate.toUTCString()}</pubDate></item></channel></rss>`,
        ),
        contentType: "application/rss+xml",
      };
    if (url.endsWith(".jpg")) return { body: Buffer.alloc(20000), contentType: "image/jpeg" };
    const text =
      "La nueva camioneta llega a México después de su presentación oficial. El fabricante ha comunicado las características del vehículo para el mercado mexicano y detalla su equipamiento. La información del lanzamiento describe los cambios de la carrocería y las opciones de la nueva generación sin introducir datos que no figuran en el comunicado original de la marca.";
    return {
      body: Buffer.from(
        `<html lang="es"><head><meta property="og:image" content="https://source.example/cover.jpg"></head><body><h1>Nueva camioneta llega a México</h1><article>${Array.from({ length: 4 }, (_, i) => `<p>Detalle ${i + 1}. ${text}</p>`).join("")}</article></body></html>`,
      ),
      contentType: "text/html",
    };
  });
  const result = await ingestRss(db, settings, now, { maxPublications: 1 });
  expect(result.published).toBe(1);
  const row = insert.mock.calls[0]?.[0];
  expect(row.published_at).toBe(Math.floor(sourceDate.getTime() / 1000));
  expect(row.fetched_at).toBeGreaterThanOrEqual(Math.floor(now.getTime() / 1000));
  expect(row.fetched_at).toBeLessThan(Math.floor(now.getTime() / 1000) + 5);
});
it("does not pass an Atom modification timestamp off as a publication date", () => {
  const entries = feedEntries(
    '<feed><entry><title>Nueva camioneta llega a México</title><link href="https://source.example/car"/><updated>2026-11-18T12:00:00Z</updated></entry></feed>',
  );
  expect(entries[0]?.published).toBe("");
});
