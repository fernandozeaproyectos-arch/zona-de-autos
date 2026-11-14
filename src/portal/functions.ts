import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { articleColumns, articleSlug, inSection } from "./model";
export const getArticles = createServerFn({ method: "GET" })
  .inputValidator((x: { page?: number; q?: string; section?: string; id?: number }) =>
    z
      .object({
        page: z.number().int().min(1).max(10000).optional(),
        q: z.string().max(200).optional(),
        section: z.string().max(30).optional(),
        id: z.number().int().positive().optional(),
      })
      .parse(x),
  )
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw new Error("No se pudo conectar con las noticias.");
    const db = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_")) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
    let query = db
      .from("articles")
      .select(articleColumns)
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("fetched_at", { ascending: false });
    if (data.id) query = query.eq("id", data.id);
    else query = query.limit(data.section ? 200 : 1000);
    const [{ data: rows, error }, { data: sources }] = await Promise.all([
      query,
      db.from("sources").select("id,name"),
    ]);
    if (error) throw new Error("No se pudieron cargar las noticias.");
    let articles = (rows || []).map((a) => ({
      ...a,
      error_msg: null,
      source_name: sources?.find((s) => s.id === a.source_id)?.name || "",
      slug: articleSlug(a),
    }));
    if (data.section) articles = articles.filter((a) => inSection(a, data.section || ""));
    if (data.q) {
      const q = data.q.toLowerCase();
      articles = articles
        .filter((a) =>
          `${a.title_es} ${a.title_en} ${a.title_pt} ${a.title_orig} ${a.summary_es}`
            .toLowerCase()
            .includes(q),
        )
        .slice(0, 40);
    }
    const total = articles.length;
    const page = data.page || 1;
    return {
      articles:
        data.q || data.section || data.id ? articles : articles.slice((page - 1) * 12, page * 12),
      total,
      page,
    };
  });
export const getPanel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Este correo no tiene acceso al panel editorial.");
    const [s, e, a] = await Promise.all([
      context.supabase.from("sources").select("*").order("name"),
      context.supabase
        .from("errors")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      context.supabase
        .from("articles")
        .select("id,title_es,status,fetched_at")
        .order("fetched_at", { ascending: false })
        .limit(5),
    ]);
    if (s.error || e.error || a.error) throw new Error("No se pudo cargar el panel.");
    return { sources: s.data || [], errors: e.data || [], last: a.data || [] };
  });
export const changeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((x: unknown) =>
    z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("add"),
          name: z.string().trim().min(1).max(120),
          url: z
            .string()
            .url()
            .max(2048)
            .refine((u) => u.startsWith("https://")),
        }),
        z.object({
          action: z.literal("toggle"),
          id: z.number().int().positive(),
          active: z.number().int().min(0).max(1),
        }),
        z.object({ action: z.literal("delete"), id: z.number().int().positive() }),
      ])
      .parse(x),
  )
  .handler(async ({ context, data }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acceso denegado.");
    const result =
      data.action === "add"
        ? await context.supabase.from("sources").insert({ name: data.name, url: data.url })
        : data.action === "toggle"
          ? await context.supabase.from("sources").update({ active: data.active }).eq("id", data.id)
          : await context.supabase.from("sources").delete().eq("id", data.id);
    if (result.error)
      throw new Error(
        data.action === "delete"
          ? "No se puede eliminar una fuente con noticias; puedes pausarla."
          : "No se pudo guardar la fuente.",
      );
    return { ok: true };
  });
export const runIngestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!admin) throw new Error("Acceso denegado.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ingestAll } = await import("./ingest.server");
    return ingestAll(supabaseAdmin);
  });
