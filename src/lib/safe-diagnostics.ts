export function diagnosticSummary(value: unknown) {
  return value instanceof Error ? value.name : "Error";
}
export function diagnosticStack(value: unknown) {
  return value instanceof Error
    ? `${value.name}\n${value.stack?.split("\n").slice(1).join("\n") || ""}`
    : "Error";
}
export function safeConsoleValue(value: unknown) {
  return value instanceof Error ? diagnosticSummary(value) : "Diagnostic omitted";
}
export function diagnosticRoute(path: string) {
  return path.split("?")[0] || "/";
}
