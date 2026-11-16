import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
export const Route = createFileRoute("/api/public/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const failure = await authenticateCronRequest(request);
        if (failure) return failure;
        return Response.json(
          {
            error: "Automatic ingestion is disabled. Editorial publication is managed from Codex.",
          },
          { status: 410 },
        );
      },
    },
  },
});
