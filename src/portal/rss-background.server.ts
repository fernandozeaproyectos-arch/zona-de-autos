import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { createRssTrace } from "@/portal/rss-trace.server";

type WaitUntilContext = { waitUntil(promise: Promise<unknown>): void };

export function hasWaitUntil(ctx: unknown): ctx is WaitUntilContext {
  return typeof (ctx as WaitUntilContext | null)?.waitUntil === "function";
}

/** Authenticates the scheduler, answers 202 at once and runs ingestion under the
 * Worker's ExecutionContext.waitUntil so the platform keeps it alive after the reply. */
export async function acceptScheduledIngestion(
  request: Request,
  ctx: WaitUntilContext,
): Promise<Response> {
  const trace = createRssTrace(request.headers.get("cf-ray"));
  const failure = await authenticateCronRequest(request);
  if (failure) {
    trace.finish(failure.status);
    return failure;
  }
  ctx.waitUntil(
    (async () => {
      try {
        const [{ supabaseAdmin }, { ingestRss }, policy] = await Promise.all([
          import("@/integrations/supabase/client.server"),
          import("@/portal/rss-engine.server"),
          import("@/portal/rss-schedule.server"),
        ]);
        const result = await trace.step("ingestion", () =>
          ingestRss(supabaseAdmin, policy.scheduledRssSettings(process.env), new Date(), {
            maxPublications: policy.scheduledRssMaxPublications,
            trace,
          }),
        );
        trace.summary(result);
        trace.finish(result.errors ? 207 : 200);
      } catch (error) {
        trace.failure(error);
        trace.finish(503);
      }
    })(),
  );
  return Response.json(
    { accepted: true, runId: trace.runId },
    { status: 202, headers: { "Cache-Control": "no-store", "X-RSS-Run-ID": trace.runId } },
  );
}
