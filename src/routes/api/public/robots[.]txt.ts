import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(
          `User-agent: *\nAllow: /\nDisallow: /panel\nDisallow: /auth\nSitemap: ${new URL(request.url).origin}/sitemap.xml\n`,
          { headers: { "Content-Type": "text/plain" } },
        ),
    },
  },
});
