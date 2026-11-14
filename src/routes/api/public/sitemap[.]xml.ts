import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { articleSlug } from "@/portal/model";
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
        const { data, error } = await db
          .from("articles")
          .select("id,title_en,title_orig,title_es,published_at,fetched_at");
        if (error) return new Response("Unavailable", { status: 503 });
        const base = new URL(request.url).origin;
        const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        const urls = [
          "/",
          "/seccion/lanzamientos",
          "/seccion/tecnologia",
          "/seccion/guias",
          "/showroom",
          ...(data || []).map((a) => `/news/${articleSlug(a)}`),
        ];
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((p) => `<url><loc>${esc(base + p)}</loc></url>`).join("")}</urlset>`,
          { headers: { "Content-Type": "application/xml" } },
        );
      },
    },
  },
});
