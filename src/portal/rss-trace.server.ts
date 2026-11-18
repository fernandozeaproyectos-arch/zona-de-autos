import { randomUUID } from "node:crypto";
export type RssStage =
  | "authorization"
  | "load_modules"
  | "ingestion"
  | "lock_claim"
  | "edition_count"
  | "source_catalog"
  | "feed_scan"
  | "article_process"
  | "feed_fetch"
  | "article_dedup"
  | "article_fetch"
  | "article_extract"
  | "title_dedup"
  | "compose"
  | "facts_dedup"
  | "cover_fetch"
  | "media_fetch"
  | "article_insert"
  | "lock_release";
type Fields = { sourceId?: number; code?: string };
export function traceFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const known = new Set([
    "source_url_rejected",
    "source_timeout",
    "source_too_large",
    "source_redirect_rejected",
    "source_unavailable",
    "source_feed_empty",
    "source_feed_not_advertised",
    "source_feed_unavailable",
    "dns_timeout",
    "dns_failure",
    "dns_unavailable",
    "private_source_rejected",
    "invalid_feed",
    "lock_unavailable",
    "lock_release_failed",
    "edition_count_unavailable",
    "rss_source_allowlist_required",
    "sources_unavailable",
    "dedup_unavailable",
    "insert_failed",
  ]);
  if (known.has(message) || /^source_http_[1-5][0-9]{2}$/.test(message)) return message;
  if (error instanceof Error && error.name === "AbortError") return "abort_observed";
  if (error instanceof Error && error.name === "TimeoutError") return "timeout_observed";
  return "unclassified";
}
export function createRssTrace(
  cfRay?: string | null,
  sink: (line: string) => void = (line) => console.info(line),
) {
  const runId = randomUUID();
  const started = Date.now();
  const correlation = cfRay && /^[a-zA-Z0-9-]{1,100}$/.test(cfRay) ? cfRay : undefined;
  let sequence = 0;
  const active = new Map<number, { stage: RssStage; sourceId?: number; started: number }>();
  function emit(event: string, values: Record<string, unknown> = {}) {
    // Never serialize Request, headers, exceptions, URLs or source bodies.
    try {
      sink(
        JSON.stringify({
          component: "zona_rss",
          runId,
          ...(correlation ? { cfRay: correlation } : {}),
          event,
          elapsedMs: Date.now() - started,
          ...values,
        }),
      );
    } catch {
      /* Logging failure must not change publication behavior. */
    }
  }
  function begin(stage: RssStage, fields: Fields = {}) {
    const spanId = ++sequence;
    const safe =
      Number.isSafeInteger(fields.sourceId) && fields.sourceId! > 0
        ? { sourceId: fields.sourceId! }
        : {};
    const at = Date.now();
    active.set(spanId, { stage, ...safe, started: at });
    emit("stage_start", { spanId, stage, ...safe });
    let ended = false;
    return (error?: unknown) => {
      if (ended) return;
      ended = true;
      active.delete(spanId);
      emit(error ? "stage_error" : "stage_end", {
        spanId,
        stage,
        ...safe,
        durationMs: Date.now() - at,
        ...(error ? { code: traceFailureCode(error) } : {}),
      });
    };
  }
  async function step<T>(
    stage: RssStage,
    task: () => PromiseLike<T>,
    sourceId?: number,
  ): Promise<T> {
    const end = begin(stage, sourceId === undefined ? {} : { sourceId });
    try {
      const result = await task();
      end();
      return result;
    } catch (error) {
      end(error);
      throw error;
    }
  }
  function snapshot(event: "heartbeat" | "request_aborted") {
    emit(event, {
      active: [...active].map(([spanId, value]) => ({
        spanId,
        stage: value.stage,
        sourceId: value.sourceId,
        durationMs: Date.now() - value.started,
      })),
    });
  }
  function summary(value: Record<string, unknown>) {
    const counts = Object.fromEntries(
      [
        "published",
        "duplicates",
        "rejected",
        "errors",
        "sources",
        "sourcesAttempted",
        "candidatesAvailable",
        "articleAttempts",
        "media_omitted",
      ]
        .filter((key) => typeof value[key] === "number")
        .map((key) => [key, value[key]]),
    );
    const skipped =
      typeof value["skipped"] === "string" && /^[a-z_]{0,50}$/.test(value["skipped"])
        ? value["skipped"]
        : "unknown";
    const reasons =
      value["rejectReasons"] && typeof value["rejectReasons"] === "object"
        ? Object.fromEntries(
            Object.entries(value["rejectReasons"])
              .filter(([key, n]) => /^[a-z_]{1,60}$/.test(key) && typeof n === "number")
              .slice(0, 20),
          )
        : {};
    emit("summary", { ...counts, skipped, rejectReasons: reasons });
  }
  emit("request_start");
  return {
    runId,
    begin,
    step,
    summary,
    snapshot,
    finish: (status: number) => emit("request_finish", { status }),
    failure: (error: unknown) => emit("request_error", { code: traceFailureCode(error) }),
  };
}
export type RssTrace = ReturnType<typeof createRssTrace>;
