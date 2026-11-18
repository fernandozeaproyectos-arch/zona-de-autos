import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("node:dns/promises", () => {
  const lookup = vi.fn();
  return { lookup, default: { lookup } };
});
vi.mock("node:https", () => {
  const request = vi.fn();
  return { request, default: { request } };
});
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { sourceFetch } from "./rss-fetch.server";
beforeEach(() => vi.clearAllMocks());
describe("RSS network boundary", () => {
  it("rejects non-HTTPS, URL credentials and nonstandard ports before a request", async () => {
    for (const url of [
      "http://example.com",
      "https://user:password@example.com",
      "https://example.com:8443/a",
    ])
      await expect(sourceFetch(url)).rejects.toThrow("source_url_rejected");
    expect(request).not.toHaveBeenCalled();
  });
  it("rejects private and mixed DNS answers before opening a socket", async () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "169.254.169.254",
      "192.168.1.1",
      "172.20.0.1",
      "100.64.0.1",
    ]) {
      vi.mocked(lookup).mockResolvedValue([{ address, family: 4 }] as never);
      await expect(sourceFetch("https://source.example/a")).rejects.toThrow(
        "private_source_rejected",
      );
    }
    vi.mocked(lookup).mockResolvedValue([
      { address: "93.184.215.14", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ] as never);
    await expect(sourceFetch("https://source.example/a")).rejects.toThrow(
      "private_source_rejected",
    );
    expect(request).not.toHaveBeenCalled();
  });
});

describe("Cloudflare Workers outbound transport", () => {
  const publicAnswer = () =>
    Response.json({ Status: 0, Answer: [{ type: 1, data: "93.184.215.14" }] });
  it("uses Web fetch and DNS-over-HTTPS without calling unsupported Node socket APIs", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("dns-query")
        ? publicAnswer()
        : new Response("<rss><channel/></rss>", {
            headers: { "content-type": "application/rss+xml" },
          }),
    );
    vi.stubGlobal("fetch", web);
    try {
      const result = await sourceFetch("https://source.example/feed");
      expect(result.body.toString()).toContain("<rss>");
      expect(result.contentType).toBe("application/rss+xml");
      expect(request).not.toHaveBeenCalled();
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rejects private DNS and revalidates redirect destinations before fetching", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "cloudflare-dns.com")
        return Response.json({
          Status: 0,
          Answer: [
            {
              type: 1,
              data:
                url.searchParams.get("name") === "private.example" ? "10.0.0.1" : "93.184.215.14",
            },
          ],
        });
      return new Response(null, {
        status: 302,
        headers: { location: "https://private.example/secret" },
      });
    });
    vi.stubGlobal("fetch", web);
    try {
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow(
        "private_source_rejected",
      );
      expect(
        web.mock.calls.some((call) => String(call[0]).startsWith("https://private.example")),
      ).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("bounds decompressed bodies and reports real source HTTP failures", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("dns-query") ? publicAnswer() : new Response("123456789"),
    );
    vi.stubGlobal("fetch", web);
    try {
      await expect(sourceFetch("https://source.example/feed", 4)).rejects.toThrow(
        "source_too_large",
      );
      web.mockImplementation(async (input: RequestInfo | URL) =>
        String(input).includes("dns-query")
          ? publicAnswer()
          : new Response("Forbidden", { status: 403 }),
      );
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow("source_http_403");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("fails closed if both DNS resolvers are unavailable", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(async (_input: RequestInfo | URL) => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", web);
    try {
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow("dns_unavailable");
      expect(web).toHaveBeenCalledTimes(2);
      expect(
        web.mock.calls.every((call) => /cloudflare-dns.com|dns.google/.test(String(call[0]))),
      ).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
