import { createFileRoute } from "@tanstack/react-router";
import assets from "@/assets/imported/map.json";
export const Route = createFileRoute("/api/public/media")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const path = new URL(request.url).searchParams.get("path") || "";
        const url = (assets as Record<string, string>)[path];
        return url ? Response.redirect(url, 302) : new Response("Not found", { status: 404 });
      },
    },
  },
});
