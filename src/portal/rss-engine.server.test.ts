import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
vi.mock("./rss-fetch.server", () => ({ sourceFetch: vi.fn() }));
import { sourceFetch } from "./rss-fetch.server";
import { feedEntries, ingestRss, canonicalSourceUrl } from "./rss-engine.server";
const settings = { NEWS_RSS_ENABLED: "true", NEWS_RSS_ALLOWED_HOSTS: "source.example" };
const now = new Date("2026-11-17T14:00:00Z");
function fakeDb({ busy = false, duplicate = false, fail = false, factsDuplicate = false } = {}) {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const rpc = vi
    .fn()
    .mockImplementation((name: string) =>
      Promise.resolve({ data: name === "claim_portal_ingestion" ? !busy : null, error: null }),
    );
  const from = vi.fn().mockImplementation((table: string) => ({
    select: () => ({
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
    }),
    insert,
  }));
  return { db: { from, rpc } as unknown as SupabaseClient<Database>, rpc, from, insert };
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
    const inserted = insert.mock.calls[0]?.[0];
    expect(inserted.summary_es).not.toBe(blocks[0]);
    expect(inserted.title_es).toContain("Nissan Kicks");
    expect(inserted.guid).toMatch(/^rss-editorial-v1:/);
    expect(JSON.parse(inserted.body_es).editorial.facts).toHaveLength(4);
    expect(JSON.parse(inserted.body_es).paragraphs.join(" ")).toContain("550.000 pesos mexicanos");
    expect(JSON.parse(inserted.body_es)).toMatchObject({
      media: [
        { type: "image", url: "https://cdn.example/interior.jpg" },
        { type: "embed", url: "https://www.youtube-nocookie.com/embed/abcdefghijk" },
      ],
    });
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
