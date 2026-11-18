import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
export const Route = createFileRoute("/api/public/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const failure = await authenticateCronRequest(request);
        if (failure) return failure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { ingestRss } = await import("@/portal/rss-engine.server");
        try {
          const { scheduledRssSettings, scheduledRssMaxPublications } =
            await import("@/portal/rss-schedule.server");
          const result = await ingestRss(
            supabaseAdmin,
            scheduledRssSettings(process.env),
            new Date(),
            {
              maxPublications: scheduledRssMaxPublications,
            },
          );
          return Response.json(result, {
            status: result.errors ? 207 : 200,
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return Response.json(
            { error: "RSS run failed; check server configuration and ingestion lock." },
            { status: 503 },
          );
        }
      },
    },
  },
});
