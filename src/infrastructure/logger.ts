export type InfrastructureEvent =
  "service_unavailable" | "migration_completed" | "job_completed" | "job_failed";
export interface LogMetadata {
  correlationId?: string;
  durationMs?: number;
}

// Explicit projection prevents accidental emission of secrets, payloads and raw errors.
export function createLogger(write: (line: string) => void) {
  return (event: InfrastructureEvent, metadata: LogMetadata = {}): void => {
    const correlationId = metadata.correlationId;
    const durationMs = metadata.durationMs;
    write(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        event,
        ...(typeof correlationId === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(correlationId)
          ? { correlationId }
          : {}),
        ...(typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0
          ? { durationMs }
          : {}),
      }),
    );
  };
}
