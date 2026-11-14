import { diagnosticSummary, diagnosticStack, diagnosticRoute } from "./safe-diagnostics";
type LovableErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type LovableEvents = {
  track?: (event: string, properties?: Record<string, unknown>) => string | null;
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: LovableErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
    __lovableReportRuntimeError?: (payload: {
      message: string;
      stack?: string;
      filename?: string;
    }) => void;
  }
}

export function reportLovableError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const safe = new Error(diagnosticSummary(error));
  safe.name = error instanceof Error ? diagnosticSummary(error).split(" ")[0] || "Error" : "Error";
  safe.stack = diagnosticStack(error);
  const route = diagnosticRoute(window.location.pathname);
  window.__lovableEvents?.captureException?.(
    safe,
    {
      source: "react_error_boundary",
      route,
      ...(context["boundary"] === "tanstack_root_error_component"
        ? { boundary: "tanstack_root_error_component" }
        : {}),
    },
    { mechanism: "react_error_boundary", handled: false, severity: "error" },
  );
  window.__lovableReportRuntimeError?.({
    message: diagnosticSummary(error),
    stack: diagnosticStack(error),
    filename: route,
  });
}
