import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(
          `User-agent: *\nAllow: /\nDisallow: /panel\nDisallow: /auth\nDisallow: /api/\nSitemap: https://zonadeautos.com/sitemap.xml\nSitemap: https://zonadeautos.com/news-sitemap.xml\n`,
          { headers: { "Content-Type": "text/plain" } },
        ),
    },
  },
});
