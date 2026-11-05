import { describe, it, expect, vi, afterEach } from "vitest";
import {
  diagnosticStack,
  diagnosticSummary,
  diagnosticRoute,
  safeConsoleValue,
} from "@/lib/safe-diagnostics";
import { describeError } from "@/lib/error-capture";
import { reportLovableError } from "@/lib/lovable-error-reporting";
const marker = "SYNTHETIC_RELEASE_SECRET_CANARY";
afterEach(() => {
  delete window.__lovableEvents;
  delete window.__lovableReportRuntimeError;
  vi.restoreAllMocks();
});
describe("F18-01 exception diagnostics omit private data", () => {
  it("removes messages, credential URLs, emails and arbitrary causes while retaining categories", () => {
    const error = new TypeError(
      `postgresql://fixture:${marker}@database.example.test/fixture reader@example.test`,
      { cause: { message: marker, payload: marker } },
    );
    expect(describeError(error)).not.toContain(marker);
    expect(describeError(error)).not.toContain("reader@example.test");
    expect(describeError(error)).toContain("TypeError");
    expect(describeError(error)).toContain("caused by: Error");
  });
  it("never preserves raw custom stack paths, function names or query strings", () => {
    const error = new Error(marker);
    error.stack = `Error: ${marker}\n    at ${marker} (https://example.test/${marker}?token=${marker}:12:34)`;
    expect(diagnosticStack(error)).toBe("Error\n    at frame1:12:34");
  });
  it("keeps only numeric status and closed error codes", () => {
    const error = Object.assign(new Error(marker), { status: 503, code: "ECONNREFUSED" });
    expect(diagnosticSummary(error)).toBe("Error (status 503) [ECONNREFUSED]");
    error.code = marker;
    expect(diagnosticSummary(error)).not.toContain(marker);
  });
  it("sanitizes non-error console values while preserving projected logger metadata", () => {
    for (const input of [marker, { password: marker }, JSON.stringify({ message: marker })])
      expect(safeConsoleValue(input)).not.toContain(marker);
    const result = JSON.parse(
      safeConsoleValue(
        JSON.stringify({
          event: "service_unavailable",
          timestamp: "2026-11-05T12:00:00.000Z",
          durationMs: 12,
          password: marker,
        }),
      ),
    );
    expect(result.event).toBe("service_unavailable");
    expect(result.durationMs).toBe(12);
    expect(result.password).toBeUndefined();
  });
  it("preserves preview hooks with a sanitized exception and an anonymous route category", () => {
    const capture = vi.fn(),
      runtime = vi.fn();
    window.__lovableEvents = { captureException: capture };
    window.__lovableReportRuntimeError = runtime;
    reportLovableError(new Error(marker), {
      boundary: "tanstack_root_error_component",
      requestBody: marker,
    });
    expect(capture).toHaveBeenCalledOnce();
    expect(runtime).toHaveBeenCalledOnce();
    const [error, context] = capture.mock.calls[0]!;
    expect(String(error)).not.toContain(marker);
    expect(context.requestBody).toBeUndefined();
    expect(JSON.stringify(runtime.mock.calls)).not.toContain(marker);
    expect(diagnosticRoute(`/articulos/${marker}`)).toBe("/articulos/:item");
    expect(diagnosticRoute(`/${marker}`)).toBe("/unknown");
  });
  it("does not leak a Response URL or serialized object through client reporting", () => {
    const runtime = vi.fn();
    window.__lovableReportRuntimeError = runtime;
    reportLovableError({ message: marker, details: marker });
    reportLovableError(new Response(null, { status: 503 }));
    expect(JSON.stringify(runtime.mock.calls)).not.toContain(marker);
    expect(runtime.mock.calls[1]?.[0].message).toBe("Response (status 503)");
  });
});
