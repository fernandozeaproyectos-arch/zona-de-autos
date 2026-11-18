import { describe, it, expect, vi, afterEach } from "vitest";
import { createRssTrace } from "./rss-trace.server";
afterEach(() => vi.useRealTimers());
describe("RSS cancellation diagnostics", () => {
  it("correlates concurrent unfinished spans and records elapsed durations", async () => {
    vi.useFakeTimers();
    const lines: string[] = [];
    const trace = createRssTrace("a5c5f46b99d9231f", (line) => lines.push(line));
    const endA = trace.begin("feed_fetch", { sourceId: 112 });
    const endB = trace.begin("cover_fetch", { sourceId: 126 });
    vi.advanceTimersByTime(1500);
    trace.snapshot("heartbeat");
    endA();
    trace.snapshot("request_aborted");
    endB();
    trace.finish(207);
    const records = lines.map((line) => JSON.parse(line));
    expect(
      records.every((row) => row.runId === trace.runId && row.cfRay === "a5c5f46b99d9231f"),
    ).toBe(true);
    expect(records.find((row) => row.event === "heartbeat").active).toHaveLength(2);
    expect(records.find((row) => row.event === "request_aborted").active).toEqual([
      expect.objectContaining({ stage: "cover_fetch", sourceId: 126, durationMs: 1500 }),
    ]);
    expect(records.filter((row) => row.event === "stage_end")[0].durationMs).toBe(1500);
  });
  it("rethrows failures without logging messages, URLs, bodies or credentials", async () => {
    const lines: string[] = [];
    const trace = createRssTrace("invalid header https://private", (line) => lines.push(line));
    const error = new Error("Bearer secret-value https://internal.example/private");
    await expect(
      trace.step(
        "article_fetch",
        async () => {
          throw error;
        },
        112,
      ),
    ).rejects.toBe(error);
    trace.summary({
      published: 0,
      errors: 1,
      body: "private-body",
      rejectReasons: { incomplete_body: 2 },
      skipped: "",
    });
    const text = lines.join("\n");
    expect(text).not.toMatch(/Bearer|secret-value|internal\.example|private-body|invalid header/);
    expect(JSON.parse(lines[2]!).code).toBe("unclassified");
    expect(JSON.parse(lines.at(-1)!).rejectReasons).toEqual({ incomplete_body: 2 });
  });
  it("cannot break ingestion if the log sink fails", async () => {
    const trace = createRssTrace(undefined, () => {
      throw new Error("logger unavailable");
    });
    await expect(trace.step("lock_claim", async () => true)).resolves.toBe(true);
  });
});
