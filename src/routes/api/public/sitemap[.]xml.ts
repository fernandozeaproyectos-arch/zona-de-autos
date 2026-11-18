import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { renderSitemap, type SitemapArticle } from "@/portal/sitemap";
export const Route = createFileRoute("/api/public/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const url = process.env["SUPABASE_URL"];
        if (!key || !url) return new Response("Unavailable", { status: 503 });
        const db = createClient(url, key, {
          auth: { persistSession: false },
          global: {
            fetch: (input, init) => {
              const h = new Headers(init?.headers);
              if (key.startsWith("sb_")) h.delete("Authorization");
              h.set("apikey", key);
              return fetch(input, { ...init, headers: h });
            },
          },
        });
        const rows: SitemapArticle[] = [];
        // PostgREST caps each response; page explicitly instead of silently losing older URLs.
        for (let offset = 0; offset < 49000; offset += 1000) {
          const { data, error } = await db
            .from("articles")
            .select("id,title_en,title_orig,title_es,published_at,fetched_at,updated_at")
            .eq("status", "published")
            .order("id", { ascending: false })
            .range(offset, offset + 999);
          if (error) return new Response("Unavailable", { status: 503 });
          rows.push(...(data || []));
          if (!data || data.length < 1000) break;
          if (offset === 48000) return new Response("Sitemap needs partitioning", { status: 503 });
        }
        return new Response(
          renderSitemap(rows, new URL(request.url).searchParams.get("kind") === "news"),
          {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=300",
              "X-Content-Type-Options": "nosniff",
            },
          },
        );
      },
    },
  },
});
