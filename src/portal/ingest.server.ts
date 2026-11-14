import { XMLParser } from "fast-xml-parser";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { onTopic, normalizeUrl } from "./ingest-policy";
type Node = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : []);
const obj = (v: unknown): Node => (v && typeof v === "object" ? (v as Node) : {});
const text = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : text(obj(v)["#text"] || "");
const clean = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
async function safeFetch(url: string, accept?: string, depth = 0): Promise<Response> {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[|.*\.local$)/i.test(
      u.hostname,
    )
  )
    throw new Error("URL pública HTTPS requerida");
  const r = await fetch(u, {
    signal: AbortSignal.timeout(12000),
    redirect: "manual",
    headers: { "User-Agent": "ZonaDeAutos/1.0", ...(accept ? { Accept: accept } : {}) },
  });
  if (r.status >= 300 && r.status < 400) {
    const location = r.headers.get("location");
    if (!location || depth >= 5) throw new Error("Redirección de fuente inválida");
    return safeFetch(new URL(location, url).toString(), accept, depth + 1);
  }
  if (!r.ok) throw new Error(`Fuente respondió ${r.status}`);
  return r;
}
async function translate(s: string, target: string): Promise<string> {
  if (!s) return s;
  if (s.length > 4000) {
    const chunks = s.match(/[\s\S]{1,3500}/g) || [];
    return (await Promise.all(chunks.map((c) => translate(c, target)))).join("");
  }
  try {
    const u = new URL("https://translate.googleapis.com/translate_a/single");
    u.search = new URLSearchParams({
      client: "gtx",
      sl: "auto",
      tl: target,
      dt: "t",
      q: s,
    }).toString();
    const json: unknown = await (await safeFetch(u.toString())).json();
    return (
      list(list(json)[0])
        .map((x) => text(list(x)[0]))
        .join("") || s
    );
  } catch {
    return s;
  }
}
async function hash(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((v) => v.toString(16).padStart(2, "0")).join("");
}
async function imageFrom(entry: Node, articleUrl: string) {
  for (const key of ["enclosure", "media:content", "media:thumbnail"])
    for (const node of list(entry[key])) {
      const u = text(obj(node)["@_url"]);
      if (u.startsWith("https://")) return u;
    }
  const raw = text(entry["content:encoded"] || entry["description"] || entry["summary"]);
  const match = raw.match(/<img[^>]+src=["']([^"']+)/i);
  if (match?.[1]) return new URL(match[1].replace(/&amp;/g, "&"), articleUrl).toString();
  try {
    const html = await (await safeFetch(articleUrl)).text();
    return (
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i)?.[1] ||
      null
    );
  } catch {
    return null;
  }
}
async function persistImage(db: SupabaseClient<Database>, url: string) {
  const r = await safeFetch(url);
  const type = r.headers.get("content-type")?.split(";")[0] || "";
  const ext: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/png": "png",
    "image/gif": "gif",
  };
  if (!ext[type]) return null;
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength < 28000 || bytes.byteLength > 10000000) return null;
  const name = `${(await hash(url)).slice(0, 20)}.${ext[type]}`;
  const { error } = await db.storage
    .from("portal-media")
    .upload(name, bytes, { contentType: type, upsert: true });
  if (error) throw new Error("No se pudo guardar la imagen.");
  const publicUrl = import.meta.env["VITE_SUPABASE_URL"];
  if (!publicUrl) throw new Error("No se pudo resolver la imagen.");
  return `/api/public/image?name=${name}`;
}
export async function ingestAll(db: SupabaseClient<Database>) {
  const { data: lock, error: lockError } = await db.rpc("claim_portal_ingestion");
  if (lockError || !lock) return { total_new: 0, errors: 0, busy: true };
  let total_new = 0,
    errors = 0,
    sources_checked = 0;
  try {
    const { data: sources, error } = await db.from("sources").select("*").eq("active", 1);
    if (error) throw new Error("No se pudieron leer las fuentes.");
    for (const source of sources || []) {
      sources_checked++;
      try {
        const xml = await (
          await safeFetch(source.url, "application/rss+xml, application/xml")
        ).text();
        if (xml.length > 5000000) throw new Error("Feed demasiado grande");
        const parsed = new XMLParser({ ignoreAttributes: false, processEntities: false }).parse(
          xml,
        );
        const entries = list(
          obj(obj(parsed)["rss"])["channel"]
            ? obj(obj(obj(parsed)["rss"])["channel"])["item"]
            : obj(obj(parsed)["feed"])["entry"],
        );
        if (!entries.length) throw new Error("El feed no contiene entradas");
        for (const raw of entries) {
          const entry = obj(raw);
          const title = clean(text(entry["title"]));
          const link = text(entry["link"]) || text(obj(list(entry["link"])[0])["@_href"]);
          if (!title || !link) continue;
          const bodyRaw = text(
            entry["content:encoded"] ||
              entry["description"] ||
              entry["summary"] ||
              entry["content"],
          );
          const body = (bodyRaw.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [bodyRaw])
            .map(clean)
            .filter((p) => p && !/(first appeared on|Read More|All rights reserved)/i.test(p));
          if (!onTopic(title, body.join(" "))) continue;
          const url_hash = await hash(normalizeUrl(link));
          const { data: existing } = await db
            .from("articles")
            .select("id")
            .or(`url_hash.eq.${url_hash},title_orig.eq.${JSON.stringify(title)}`)
            .limit(1);
          if (existing?.length) continue;
          try {
            const image_url = await imageFrom(entry, link);
            const image_path = image_url ? await persistImage(db, image_url) : null;
            const [title_es, title_en, title_pt, es, en, pt] = await Promise.all([
              translate(title, "es"),
              translate(title, "en"),
              translate(title, "pt"),
              translate(body.join("\n"), "es"),
              translate(body.join("\n"), "en"),
              translate(body.join("\n"), "pt"),
            ]);
            const date = Date.parse(
              text(entry["pubDate"] || entry["published"] || entry["updated"]),
            );
            const now = Math.floor(Date.now() / 1000);
            const { error: insertError } = await db
              .from("articles")
              .insert({
                source_id: source.id,
                guid: text(entry["guid"] || entry["id"]) || link,
                url: link,
                url_hash,
                title_orig: title,
                title_es,
                title_en,
                title_pt,
                summary_es: es.split("\n")[0]?.slice(0, 320) || "",
                summary_en: en.split("\n")[0]?.slice(0, 320) || "",
                summary_pt: pt.split("\n")[0]?.slice(0, 320) || "",
                body_es: JSON.stringify(es.split("\n")),
                body_en: JSON.stringify(en.split("\n")),
                body_pt: JSON.stringify(pt.split("\n")),
                image_path,
                image_url,
                status: "published",
                published_at: Number.isFinite(date) ? Math.floor(date / 1000) : null,
                fetched_at: now,
              });
            if (insertError) throw new Error("No se pudo guardar la noticia");
            total_new++;
            if (!image_path)
              await db
                .from("errors")
                .insert({
                  scope: "article",
                  source_id: source.id,
                  detail: `Sin imagen descargable: ${link}`,
                });
          } catch (e) {
            errors++;
            await db
              .from("errors")
              .insert({
                scope: "article",
                source_id: source.id,
                detail: e instanceof Error ? e.message : "Error al leer artículo",
              });
          }
        }
      } catch (e) {
        errors++;
        await db
          .from("errors")
          .insert({
            scope: "source",
            source_id: source.id,
            detail: e instanceof Error ? e.message : "Error de lectura RSS",
          });
      }
    }
    const { data: pending } = await db
      .from("articles")
      .select("id,image_url,image_path,summary_es,status,title_orig")
      .in("status", ["pending", "error"])
      .limit(20);
    for (const a of pending || []) {
      try {
        if (!a.image_path && a.image_url) {
          const p = await persistImage(db, a.image_url);
          await db
            .from("articles")
            .update(
              p ? { image_path: p, status: "published" } : { error_msg: "Imagen no descargable" },
            )
            .eq("id", a.id);
        } else if (!a.summary_es)
          await db
            .from("articles")
            .update({ summary_es: await translate(a.title_orig || "", "es"), status: "published" })
            .eq("id", a.id);
      } catch {
        errors++;
      }
    }
    return { total_new, errors, sources_checked, busy: false };
  } finally {
    await db.rpc("release_portal_ingestion");
  }
}
