import { describe, it, expect, vi, beforeEach } from "vitest";
const mock = vi.hoisted(() => ({ select: vi.fn(), in: vi.fn(), ingest: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ select: mock.select }) },
}));
vi.mock("./rss-engine.server", () => ({ ingestRss: mock.ingest }));
import { runRssFromOperations } from "./rss-operations.server";
beforeEach(() => {
  vi.clearAllMocks();
  mock.select.mockReturnValue({ in: mock.in });
  mock.ingest.mockResolvedValue({ published: 0, errors: 0 });
});
describe("authenticated connector runs the actual RSS worker", () => {
  it("passes only stored selected source hosts and a bounded one-shot limit to ingestRss", async () => {
    mock.in.mockResolvedValue({
      data: [{ id: 107, url: "https://prensa.ren-mex.com/prensa/feed/" }],
      error: null,
    });
    await runRssFromOperations([107], 1, {
      NEWS_RSS_ENABLED: "false",
      NEWS_RSS_ALLOWED_HOSTS: "unrelated.example",
    });
    expect(mock.ingest).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        NEWS_RSS_ENABLED: "true",
        NEWS_RSS_ALLOWED_HOSTS: "prensa.ren-mex.com",
      }),
      expect.any(Date),
      { sourceIds: [107], maxPublications: 1 },
    );
  });
  it("does not execute a missing or invalid source and never inserts a handcrafted article", async () => {
    mock.in.mockResolvedValue({ data: [], error: null });
    await expect(runRssFromOperations([107], 1, {})).rejects.toThrow("not_found");
    expect(mock.ingest).not.toHaveBeenCalled();
    mock.in.mockResolvedValue({ data: [{ id: 107, url: "http://bad.example/feed" }], error: null });
    await expect(runRssFromOperations([107], 1, {})).rejects.toThrow("invalid");
    expect(mock.ingest).not.toHaveBeenCalled();
  });
});
