import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
export const Route = createFileRoute("/api/public/image")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const name = new URL(request.url).searchParams.get("name") || "";
        if (!/^[a-f0-9]{20}\.(jpg|webp|png|gif)$/.test(name))
          return new Response("Not found", { status: 404 });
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
        const { data: article, error: articleError } = await db
          .from("articles")
          .select("id")
          .eq("image_path", `/api/public/image?name=${name}`)
          .limit(1);
        if (articleError || !article?.length) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("portal-media").download(name);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "Content-Type": data.type,
            "Cache-Control": "public,max-age=86400",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
