import { diagnosticStack, diagnosticSummary, safeConsoleValue } from "./safe-diagnostics";
// Captures the original Error out-of-band so server.ts can recover the stack
// when h3 has already swallowed the throw into a generic 500 Response.

let lastCapturedError: { error: unknown; at: number } | undefined;
const TTL_MS = 5_000;

function record(error: unknown) {
  lastCapturedError = { error, at: Date.now() };
}

// Preserve causal diagnostic categories without serializing messages or payloads.
const CAUSE_DEPTH_LIMIT = 5;
export function describeError(error: unknown): string {
  const parts = [diagnosticStack(error)];
  let current = error instanceof Error ? error.cause : undefined;
  for (let depth = 1; depth < CAUSE_DEPTH_LIMIT && current != null; depth++) {
    parts.push(`caused by: ${diagnosticSummary(current)}`);
    current = current instanceof Error ? current.cause : undefined;
  }
  return parts.join("\n");
}

// Wrap console.error so errors logged by any layer — including h3's internal
// unhandled-error logging, which this file cannot hook directly — are both
// recorded for consumeLastCapturedError and reduced to safe diagnostic metadata.
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const expanded = args.map((arg) => {
    if (!(arg instanceof Error)) return safeConsoleValue(arg);
    record(arg);
    return describeError(arg);
  });
  originalConsoleError(...expanded);
};

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("error", (event) => record((event as ErrorEvent).error ?? event));
  globalThis.addEventListener("unhandledrejection", (event) =>
    record((event as PromiseRejectionEvent).reason),
  );
}

export function consumeLastCapturedError(): unknown {
  if (!lastCapturedError) return undefined;
  if (Date.now() - lastCapturedError.at > TTL_MS) {
    lastCapturedError = undefined;
    return undefined;
  }
  const { error } = lastCapturedError;
  lastCapturedError = undefined;
  return error;
}
