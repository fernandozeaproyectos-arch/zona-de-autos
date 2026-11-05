// Error messages, arbitrary objects, URLs and causes can contain credentials or PII.
// Keep only closed diagnostic categories and numeric frame positions in shared logs.
const names = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
  "CmsError",
  "RssError",
  "ZodError",
  "HTTPError",
  "TimeoutError",
  "AbortError",
]);
const codes = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "23505",
  "23503",
  "28P01",
  "42501",
  "40001",
  "40P01",
  "08006",
]);
export function diagnosticSummary(value: unknown) {
  const v = value as {
    name?: unknown;
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
  } | null;
  const name =
    value instanceof Response
      ? "Response"
      : value instanceof Error && names.has(value.name)
        ? value.name
        : "Error";
  const status = v?.status ?? v?.statusCode,
    code = v?.code;
  return (
    name +
    (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599
      ? ` (status ${status})`
      : "") +
    (typeof code === "string" && codes.has(code) ? ` [${code}]` : "")
  );
}
export function diagnosticStack(value: unknown) {
  const positions =
    value instanceof Error
      ? (value.stack
          ?.split("\n")
          .slice(1)
          .flatMap((line) => {
            const match = line.match(/:(\d{1,7}):(\d{1,7})\)?$/);
            return match ? [`${Number(match[1])}:${Number(match[2])}`] : [];
          })
          .slice(0, 8) ?? [])
      : [];
  return [diagnosticSummary(value), ...positions.map((p, i) => `    at frame${i + 1}:${p}`)].join(
    "\n",
  );
}
export function diagnosticRoute(path: string) {
  const exact = [
    "/",
    "/admin",
    "/articulos",
    "/vehiculos",
    "/buscar",
    "/comparador",
    "/calculadoras",
    "/comunidad",
    "/zona-ia",
    "/privacidad",
    "/comercial",
  ];
  if (exact.includes(path)) return path;
  for (const prefix of ["/articulos/", "/vehiculos/", "/secciones/"])
    if (path.startsWith(prefix)) return `${prefix}:item`;
  return "/unknown";
}
export function safeConsoleValue(value: unknown) {
  if (value instanceof Error) return diagnosticStack(value);
  // Preserve the existing logger's closed event vocabulary, never arbitrary fields.
  let parsed: unknown = value;
  try {
    if (typeof value === "string") parsed = JSON.parse(value);
  } catch {
    return "Diagnostic omitted (non-error)";
  }
  const p = parsed as {
    event?: unknown;
    timestamp?: unknown;
    correlationId?: unknown;
    durationMs?: unknown;
  } | null;
  if (
    p &&
    typeof p.event === "string" &&
    ["service_unavailable", "migration_completed", "job_completed", "job_failed"].includes(p.event)
  )
    return JSON.stringify({
      event: p.event,
      ...(typeof p.timestamp === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(p.timestamp)
        ? { timestamp: p.timestamp }
        : {}),
      ...(typeof p.correlationId === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(p.correlationId)
        ? { correlationId: p.correlationId }
        : {}),
      ...(typeof p.durationMs === "number" && Number.isFinite(p.durationMs) && p.durationMs >= 0
        ? { durationMs: p.durationMs }
        : {}),
    });
  return "Diagnostic omitted (non-error)";
}
