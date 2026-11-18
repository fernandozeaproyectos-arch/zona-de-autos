import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { createRssTrace } from "@/portal/rss-trace.server";
export const Route = createFileRoute("/api/public/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const trace = createRssTrace(request.headers.get("cf-ray"));
        const aborted = () => trace.snapshot("request_aborted");
        request.signal.addEventListener("abort", aborted, { once: true });
        if (request.signal.aborted) aborted();
        const heartbeat = setInterval(() => trace.snapshot("heartbeat"), 10_000);
        const respond = (body: unknown, status: number) => {
          trace.finish(status);
          return Response.json(body, {
            status,
            headers: { "Cache-Control": "no-store", "X-RSS-Run-ID": trace.runId },
          });
        };
        try {
          const failure = await trace.step("authorization", () => authenticateCronRequest(request));
          if (failure) {
            trace.finish(failure.status);
            return failure;
          }
          const { supabaseAdmin, ingestRss, scheduledRssSettings, scheduledRssMaxPublications } =
            await trace.step("load_modules", async () => {
              const [db, engine, policy] = await Promise.all([
                import("@/integrations/supabase/client.server"),
                import("@/portal/rss-engine.server"),
                import("@/portal/rss-schedule.server"),
              ]);
              return { ...db, ...engine, ...policy };
            });
          const result = await trace.step("ingestion", () =>
            ingestRss(supabaseAdmin, scheduledRssSettings(process.env), new Date(), {
              maxPublications: scheduledRssMaxPublications,
              trace,
            }),
          );
          trace.summary(result);
          return respond({ ...result, runId: trace.runId }, result.errors ? 207 : 200);
        } catch (error) {
          trace.failure(error);
          return respond(
            { error: "RSS run failed; correlate server logs with runId.", runId: trace.runId },
            503,
          );
        } finally {
          clearInterval(heartbeat);
          request.signal.removeEventListener("abort", aborted);
        }
      },
    },
  },
});
