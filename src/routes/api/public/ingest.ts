import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
export const Route = createFileRoute("/api/public/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const failure = await authenticateCronRequest(request);
        if (failure) return failure;
        const { cloudAdmin } = await import("@/portal/cloud-admin.server");
        const { generateNews } = await import("@/portal/news-web.server");
        return Response.json(await generateNews(cloudAdmin()));
      },
    },
  },
});
