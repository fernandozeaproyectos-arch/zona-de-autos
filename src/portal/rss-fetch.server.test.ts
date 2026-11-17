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
