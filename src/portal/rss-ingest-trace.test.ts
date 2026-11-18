import { it, expect, vi, beforeEach, afterEach } from "vitest";
const mock = vi.hoisted(() => ({ auth: vi.fn(), ingest: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("@/integrations/supabase/cron-auth", () => ({ authenticateCronRequest: mock.auth }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("@/portal/rss-engine.server", () => ({ ingestRss: mock.ingest }));
import { Route } from "@/routes/api/public/ingest";
const post = (
  Route as unknown as {
    options: {
      server: { handlers: { POST: (context: { request: Request }) => Promise<Response> } };
    };
  }
).options.server.handlers.POST;
let lines: string[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  lines = [];
  vi.spyOn(console, "info").mockImplementation((line) => lines.push(String(line)));
  mock.auth.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
it("logs observed request abort and unfinished stages, then cleans up heartbeat timers", async () => {
  const controller = new AbortController();
  let complete: (value: unknown) => void = () => {};
  mock.ingest.mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const promise = post({
    request: new Request("https://example.test/api/public/ingest", {
      method: "POST",
      headers: { "cf-ray": "a5c5f46b99d9231f" },
      signal: controller.signal,
    }),
  });
  await vi.waitFor(() => expect(mock.ingest).toHaveBeenCalled());
  await vi.advanceTimersByTimeAsync(10000);
  controller.abort();
  complete({ published: 0, errors: 0, duplicates: 2, skipped: "", rejectReasons: {} });
  const response = await promise;
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.runId).toBe(response.headers.get("X-RSS-Run-ID"));
  const records = lines.map((line) => JSON.parse(line));
  expect(records).toContainEqual(expect.objectContaining({ event: "heartbeat" }));
  expect(records).toContainEqual(
    expect.objectContaining({
      event: "request_aborted",
      active: [expect.objectContaining({ stage: "ingestion" })],
    }),
  );
  expect(records).toContainEqual(
    expect.objectContaining({ event: "summary", published: 0, duplicates: 2 }),
  );
  expect(vi.getTimerCount()).toBe(0);
});
it("records sanitized 503 errors and also clears timers on import/engine failure", async () => {
  mock.ingest.mockRejectedValue(new Error("private-token https://internal.example"));
  const response = await post({
    request: new Request("https://example.test/api/public/ingest", { method: "POST" }),
  });
  expect(response.status).toBe(503);
  expect(lines.join("")).not.toMatch(/private-token|internal\.example/);
  expect(lines.map((line) => JSON.parse(line))).toContainEqual(
    expect.objectContaining({ event: "request_error", code: "unclassified" }),
  );
  expect(vi.getTimerCount()).toBe(0);
});
it("does not execute ingestion when cron authentication fails", async () => {
  mock.auth.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
  const response = await post({
    request: new Request("https://example.test/api/public/ingest", { method: "POST" }),
  });
  expect(response.status).toBe(401);
  expect(mock.ingest).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
