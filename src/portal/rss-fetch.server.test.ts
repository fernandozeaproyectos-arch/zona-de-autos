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
  it("uses native platform fetch without DNS-over-HTTPS or Node sockets", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response("<rss><channel/></rss>", {
          headers: { "content-type": "application/rss+xml" },
        }),
    );
    vi.stubGlobal("fetch", web);
    try {
      const value = await sourceFetch("https://source.example/feed");
      expect(value.body.toString()).toContain("<rss>");
      expect(web).toHaveBeenCalledTimes(1);
      expect(web.mock.calls[0]?.[0]).toBe("https://source.example/feed");
      expect(lookup).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rejects private literals and unsafe redirect URLs before issuing the next fetch", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(
      async () =>
        new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secret" } }),
    );
    vi.stubGlobal("fetch", web);
    try {
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow(
        "private_source_rejected",
      );
      expect(web).toHaveBeenCalledTimes(1);
      await expect(sourceFetch("https://metadata.google.internal/latest")).rejects.toThrow(
        "source_url_rejected",
      );
      expect(web).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("enforces body bounds, HTTPS and observable HTTP failures", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    const web = vi.fn(async () => new Response("123456789"));
    vi.stubGlobal("fetch", web);
    try {
      await expect(sourceFetch("https://source.example/feed", 4)).rejects.toThrow(
        "source_too_large",
      );
      web.mockImplementation(async () => new Response("Forbidden", { status: 403 }));
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow("source_http_403");
      await expect(sourceFetch("http://source.example/feed")).rejects.toThrow(
        "source_url_rejected",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("does not turn platform network failures into successful feeds", async () => {
    vi.stubGlobal("WebSocketPair", class {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Platform network failure");
      }),
    );
    try {
      await expect(sourceFetch("https://source.example/feed")).rejects.toThrow(
        "Platform network failure",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
