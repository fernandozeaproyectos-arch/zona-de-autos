import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { generateNews } from "./news-web.server";
import { webcrypto } from "node:crypto";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("web generation execution", () => {
  it("does not overlap an existing run", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    const from = vi.fn();
    const result = await generateNews({ rpc, from } as unknown as SupabaseClient<Database>);
    expect(result.busy).toBe(true);
    expect(from).not.toHaveBeenCalled();
  });
  it("reports database lock failure rather than claiming a successful empty run", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: "backend unavailable" } });
    await expect(generateNews({ rpc } as unknown as SupabaseClient<Database>)).rejects.toThrow(
      "lock",
    );
  });
  it("releases the lock after a source database failure", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const chain = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: "unavailable" } }),
    };
    chain.select.mockReturnValue(chain);
    chain.eq.mockReturnValue(chain);
    const db = { rpc, from: vi.fn().mockReturnValue(chain) };
    await expect(generateNews(db as unknown as SupabaseClient<Database>)).rejects.toThrow(
      "sources",
    );
    expect(rpc).toHaveBeenLastCalledWith("release_portal_ingestion");
  });
  it("saves a sourced web story with translated text and an image, without requesting a feed", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    vi.stubGlobal("crypto", webcrypto);
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const insert = vi.fn().mockResolvedValue({ error: null });
    const upload = vi.fn().mockResolvedValue({ error: null });
    const sources = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi
        .fn()
        .mockResolvedValue({
          data: [{ id: 1, name: "Car maker", url: "https://cars.example.com/feed.xml" }],
          error: null,
        }),
    };
    sources.select.mockReturnValue(sources);
    sources.eq.mockReturnValue(sources);
    const articles = {
      select: vi.fn(),
      eq: vi.fn(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      insert,
    };
    articles.select.mockReturnValue(articles);
    articles.eq.mockReturnValue(articles);
    const db = {
      rpc,
      from: vi.fn((table: string) => (table === "sources" ? sources : articles)),
      storage: { from: vi.fn().mockReturnValue({ upload }) },
    };
    const edition = {
      title: "Manufacturer unveils an electric hatchback",
      summary: "The manufacturer has announced an electric hatchback in its latest release.",
      paragraphs: [
        "The manufacturer presented an electric hatchback in its latest announcement.",
        "The announcement describes the new vehicle and its electric powertrain.",
      ],
    };
    const fetchMock = vi.fn(async (input: string) => {
      if (input === "https://cars.example.com/")
        return new Response(
          '<a href="/news/manufacturer-unveils-electric-hatchback">Manufacturer unveils an electric hatchback</a>',
          { headers: { "content-type": "text/html" } },
        );
      if (input.endsWith(".jpg"))
        return new Response(new Uint8Array(2000), { headers: { "content-type": "image/jpeg" } });
      if (input.includes("ai.gateway"))
        return Response.json({
          choices: [
            { message: { content: JSON.stringify({ es: edition, en: edition, pt: edition }) } },
          ],
        });
      return new Response(
        `<script type="application/ld+json">${JSON.stringify({ "@type": "NewsArticle", headline: edition.title, description: `${edition.summary} ${edition.paragraphs.join(" ")}`, datePublished: new Date().toISOString(), image: "/car.jpg" })}</script>`,
        { headers: { "content-type": "text/html" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await generateNews(db as unknown as SupabaseClient<Database>);
    expect(result.total_new).toBe(1);
    expect(result.errors).toBe(0);
    expect(upload).toHaveBeenCalledOnce();
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "published",
        source_id: 1,
        title_es: edition.title,
        image_path: expect.stringContaining("/api/public/image?name="),
      }),
    );
    expect(fetchMock.mock.calls.some(([url]) => url.includes("feed.xml"))).toBe(false);
    expect(rpc).toHaveBeenLastCalledWith("release_portal_ingestion");
  });
});
