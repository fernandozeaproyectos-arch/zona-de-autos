import { createHash } from "node:crypto";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { composeEditorial } from "./rss-editorial";
import { sourceFetch } from "./rss-fetch.server";
import { extractStory, relevance, validateStory } from "./rss-content";
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : []);
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const string = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : String(object(v)["#text"] || "");
export function feedEntries(xml: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw new Error("invalid_feed");
  const root = object(
    new XMLParser({ ignoreAttributes: false, processEntities: true, htmlEntities: true }).parse(
      xml,
    ),
  );
  const channel = object(object(root["rss"])["channel"]),
    atom = object(root["feed"]);
  return array(channel["item"] || atom["entry"])
    .slice(0, 30)
    .map((value) => {
      const item = object(value);
      const link =
        typeof item["link"] === "string"
          ? item["link"]
          : array(item["link"])
              .map(object)
              .find((n) => !n["@_rel"] || n["@_rel"] === "alternate")?.["@_href"];
      return {
        title: string(item["title"]),
        url: string(link),
        guid: string(item["guid"] || item["id"]),
        published: string(item["pubDate"] || item["published"] || item["updated"]),
        summary: string(
          item["description"] || item["summary"] || item["content:encoded"] || item["content"],
        ),
      };
    })
    .filter((item) => item["title"] && item["url"]);
}
export function canonicalSourceUrl(value: string) {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^(fbclid|gclid)$/.test(key)) url.searchParams.delete(key);
  return url.href;
}
export async function ingestRss(
  db: SupabaseClient<Database>,
  settings: Record<string, string | undefined> = process.env,
  now = new Date(),
) {
  const summary = {
    published: 0,
    duplicates: 0,
    rejected: 0,
    errors: 0,
    sources: 0,
    media_omitted: 0,
    skipped: "",
  };
  if (settings["NEWS_RSS_ENABLED"] !== "true") return { ...summary, skipped: "disabled" };
  const hosts = (settings["NEWS_RSS_ALLOWED_HOSTS"] || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!hosts.length) throw new Error("rss_source_allowlist_required");
  const { data: lock, error: lockError } = await db.rpc("claim_portal_ingestion");
  if (lockError) throw new Error("lock_unavailable");
  if (!lock) return { ...summary, skipped: "busy" };
  const deadline = Date.now() + 90000;
  try {
    const { data: sources, error } = await db.from("sources").select("*").eq("active", 1);
    if (error) throw new Error("sources_unavailable");
    const queue: Array<
      ReturnType<typeof feedEntries>[number] & { source_id: number; source_name: string }
    > = [];
    for (const source of sources || []) {
      if (Date.now() > deadline) break;
      try {
        const host = new URL(source.url).hostname;
        if (!hosts.includes(host)) {
          summary.rejected++;
          continue;
        }
        const feed = await sourceFetch(source.url);
        summary.sources++;
        for (const item of feedEntries(feed.body.toString("utf8"))) {
          const target = new URL(item["url"]);
          if (
            target.protocol !== "https:" ||
            (target.hostname !== host && !hosts.includes(target.hostname))
          ) {
            summary.rejected++;
            continue;
          }
          if (relevance(item["title"], item["summary"]) > 0)
            queue.push({ ...item, source_id: source.id, source_name: source.name });
        }
      } catch {
        summary.errors++;
      }
    }
    queue.sort((a, b) => relevance(b.title, b.summary) - relevance(a.title, a.summary));
    for (const item of queue) {
      if (Date.now() > deadline || summary.published >= 5) break;
      try {
        const url = canonicalSourceUrl(item["url"]),
          hash = createHash("sha256").update(url).digest("hex");
        const { data: existing, error: queryError } = await db
          .from("articles")
          .select("id")
          .eq("url_hash", hash)
          .limit(1);
        if (queryError) throw new Error("dedup_unavailable");
        if (existing?.length) {
          summary.duplicates++;
          continue;
        }
        const page = await sourceFetch(url);
        if (!/text\/html/i.test(page.contentType)) {
          summary.rejected++;
          continue;
        }
        const story = extractStory(page.body.toString("utf8"), url);
        const date = Date.parse(item["published"] || story.published);
        if (
          validateStory(story) ||
          !Number.isFinite(date) ||
          date > now.getTime() + 300000 ||
          date < now.getTime() - 72 * 3600000
        ) {
          summary.rejected++;
          continue;
        }
        const { data: titleMatch, error: titleError } = await db
          .from("articles")
          .select("id")
          .eq("title_orig", story.title)
          .limit(1);
        if (titleError) throw new Error("dedup_unavailable");
        if (titleMatch?.length) {
          summary.duplicates++;
          continue;
        }
        const draft = composeEditorial({
          title: story.title,
          paragraphs: story.paragraphs,
          sourceName: item.source_name,
          url,
        });
        if (!draft) {
          summary.rejected++;
          continue;
        }
        const editorialGuid = `rss-editorial-v1:${createHash("sha256").update(draft.fingerprint).digest("hex")}`;
        const { data: sameFacts, error: factsError } = await db
          .from("articles")
          .select("id")
          .eq("guid", editorialGuid)
          .limit(1);
        if (factsError) throw new Error("dedup_unavailable");
        if (sameFacts?.length) {
          summary.duplicates++;
          continue;
        }
        const cover = await sourceFetch(story.image!, 10_000_000);
        if (!/^image\/(jpeg|png|webp)/i.test(cover.contentType) || cover.body.length < 15000) {
          summary.rejected++;
          continue;
        }
        // Only include media explicitly embedded in the original article; no stock substitutions.
        const media = [];
        for (const asset of story.media) {
          if (Date.now() > deadline) {
            summary.media_omitted++;
            continue;
          }
          if (asset.type === "image") {
            try {
              const result = await sourceFetch(asset.url, 10_000_000);
              if (
                !/^image\/(jpeg|png|webp)/i.test(result.contentType) ||
                result.body.length < 15000
              ) {
                summary.media_omitted++;
                continue;
              }
            } catch {
              summary.media_omitted++;
              continue;
            }
          }
          media.push(asset);
        }
        const { error: insertError } = await db.from("articles").insert({
          source_id: item["source_id"],
          guid: editorialGuid,
          url,
          url_hash: hash,
          title_orig: story.title,
          title_es: draft.title,
          summary_es: draft.summary,
          body_es: JSON.stringify({
            version: 1,
            paragraphs: draft.paragraphs,
            media,
            editorial: {
              version: draft.templateVersion,
              facts: draft.facts,
              source_guid: item["guid"] || url,
            },
          }),
          image_path: story.image,
          image_url: story.image,
          status: "published",
          published_at: Math.floor(date / 1000),
          fetched_at: Math.floor(now.getTime() / 1000),
        });
        if (insertError) {
          if (insertError.code === "23505") summary.duplicates++;
          else throw new Error("insert_failed");
        } else summary.published++;
      } catch {
        summary.errors++;
      }
    }
    return summary;
  } finally {
    const { error } = await db.rpc("release_portal_ingestion");
    if (error) throw new Error("lock_release_failed");
  }
}
