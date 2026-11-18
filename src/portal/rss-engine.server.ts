import { planRssCandidates } from "./rss-candidates";
import { rssPublicationWindow } from "./rss-cadence";
import type { RssTrace, RssStage } from "./rss-trace.server";
import { createHash } from "node:crypto";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { cleanNarrativeParagraphs, composeNarrative } from "./rss-narrative";
import { sourceFetch } from "./rss-fetch.server";
import {
  discoverFeedLinks,
  extractStory,
  feedPriority,
  publicMediaUrl,
  validateStory,
} from "./rss-content";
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
        images: [
          ...array(item["enclosure"])
            .filter((value) => /^image\//i.test(string(object(value)["@_type"])))
            .map((value) => string(object(value)["@_url"])),
          ...array(item["media:thumbnail"]).map((value) => string(object(value)["@_url"])),
          ...array(item["media:content"])
            .filter(
              (value) =>
                object(value)["@_medium"] === "image" ||
                /^image\//i.test(string(object(value)["@_type"])),
            )
            .map((value) => string(object(value)["@_url"])),
        ]
          .map((value) => publicMediaUrl(value, string(link)))
          .filter((value): value is string => Boolean(value)),
        guid: string(item["guid"] || item["id"]),
        published: string(item["pubDate"] || item["published"] || item["updated"]),
        summary: string(
          item["description"] || item["summary"] || item["content:encoded"] || item["content"],
        ),
      };
    })
    .filter((item) => item["title"] && item["url"]);
}
export function rotateRssSources<T extends { id: number; url: string }>(
  sources: T[],
  edition: number,
): T[] {
  const sorted = [...sources].sort((a, b) => a.id - b.id);
  const mexico = (source: T) => {
    try {
      return new URL(source.url).hostname.endsWith(".mx");
    } catch {
      return false;
    }
  };
  const rotate = (items: T[]) => {
    if (!items.length) return [];
    const start = edition % items.length;
    return [...items.slice(start), ...items.slice(0, start)];
  };
  return [...rotate(sorted.filter(mexico)), ...rotate(sorted.filter((source) => !mexico(source)))];
}
export function canonicalSourceUrl(value: string) {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^(fbclid|gclid)$/.test(key)) url.searchParams.delete(key);
  return url.href;
}
export function rssFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (
    /^(source_[a-z_]+(?:_[0-9]{3})?|dns_[a-z_]+|private_source_rejected|invalid_feed|dedup_unavailable|insert_failed)$/.test(
      message,
    )
  )
    return message;
  if (/not implemented|not supported|unref/i.test(message)) return "runtime_unsupported";
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) return "dns_failure";
  if (/TLS|SSL|CERT/.test(code)) return "tls_failure";
  return "source_unavailable";
}
export async function ingestRss(
  db: SupabaseClient<Database>,
  settings: Record<string, string | undefined> = process.env,
  now = new Date(),
  options: { sourceIds?: number[]; maxPublications?: number; trace?: RssTrace } = {},
) {
  const trace = options.trace;
  const step = <T>(stage: RssStage, task: () => PromiseLike<T>, sourceId?: number): Promise<T> =>
    trace ? trace.step(stage, task, sourceId) : Promise.resolve(task());
  const summary = {
    pipeline: "narrative-glossary-v2",
    failures: [] as Array<{ sourceId: number; stage: string; code: string }>,
    rejectReasons: {} as Record<string, number>,
    published: 0,
    duplicates: 0,
    rejected: 0,
    errors: 0,
    sources: 0,
    sourcesRequested: options.sourceIds?.length ?? 0,
    sourcesAttempted: 0,
    candidatesAvailable: 0,
    articleAttempts: 0,
    media_omitted: 0,
    skipped: "",
  };
  if (settings["NEWS_RSS_ENABLED"] !== "true") return { ...summary, skipped: "disabled" };
  const hosts = (settings["NEWS_RSS_ALLOWED_HOSTS"] || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!hosts.length) throw new Error("rss_source_allowlist_required");
  const { data: lock, error: lockError } = await step("lock_claim", () =>
    db.rpc("claim_portal_ingestion"),
  );
  if (lockError) throw new Error("lock_unavailable");
  if (!lock) return { ...summary, skipped: "busy" };
  const started = Date.now();
  const deadline = started + 90000;
  const { start: windowStart, end: windowEnd, edition } = rssPublicationWindow(now.getTime());
  try {
    const { count: alreadyPublished, error: countError } = await step("edition_count", () =>
      db
        .from("articles")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .like("guid", "rss-editorial-v1:%")
        .gte("fetched_at", Math.floor(windowStart / 1000))
        .lt("fetched_at", Math.floor(windowEnd / 1000)),
    );
    if (countError || alreadyPublished === null) throw new Error("edition_count_unavailable");
    const capacity = Math.min(options.maxPublications ?? 5, Math.max(0, 5 - alreadyPublished));
    if (!capacity) return { ...summary, skipped: "edition_full" };
    const sourceQuery = db.from("sources").select("*");
    const { data: sources, error } = options.sourceIds?.length
      ? await step("source_catalog", () => sourceQuery.in("id", options.sourceIds!))
      : await step("source_catalog", () => sourceQuery.eq("active", 1));
    if (error) throw new Error("sources_unavailable");
    const queue: Array<
      ReturnType<typeof feedEntries>[number] & { source_id: number; source_name: string }
    > = [];
    const pending = rotateRssSources(sources || [], edition);
    const inspectSource = async (source: (typeof pending)[number]) => {
      summary.sourcesAttempted++;
      const endSource = trace?.begin("feed_scan", { sourceId: source.id });
      try {
        const host = new URL(source.url).hostname;
        if (!hosts.includes(host)) {
          summary.rejected++;
          return;
        }
        let feed = await step("feed_fetch", () => sourceFetch(source.url), source.id);
        let entries: ReturnType<typeof feedEntries>;
        const body = feed.body.toString("utf8");
        if (/<!doctype html|<html[\s>]/i.test(body)) {
          const links = discoverFeedLinks(body, source.url);
          if (!links.length) throw new Error("source_feed_not_advertised");
          let found: ReturnType<typeof feedEntries> | undefined;
          for (const link of links) {
            try {
              feed = await step("feed_fetch", () => sourceFetch(link), source.id);
              const candidate = feedEntries(feed.body.toString("utf8"));
              if (candidate.length) {
                found = candidate;
                break;
              }
            } catch {
              /* Try the next explicitly advertised feed. */
            }
          }
          if (!found) throw new Error("source_feed_unavailable");
          entries = found;
        } else entries = feedEntries(body);
        if (!entries.length) throw new Error("source_feed_empty");
        summary.sources++;
        for (const item of entries) {
          const target = new URL(item["url"]);
          if (
            target.protocol !== "https:" ||
            (target.hostname.replace(/^www\./, "") !== host.replace(/^www\./, "") &&
              !hosts.includes(target.hostname))
          ) {
            summary.rejected++;
            continue;
          }
          const feedDate = Date.parse(item["published"]);
          if (
            Number.isFinite(feedDate) &&
            (feedDate > now.getTime() + 300000 || feedDate < now.getTime() - 72 * 3600000)
          ) {
            // Same 72h rule applied later; skipping here avoids fetching stale articles.
            summary.rejected++;
            summary.rejectReasons["invalid_date"] =
              (summary.rejectReasons["invalid_date"] || 0) + 1;
            continue;
          }
          if (feedPriority(item["title"], item["summary"]) > 0)
            queue.push({ ...item, source_id: source.id, source_name: source.name });
          else {
            summary.rejected++;
            summary.rejectReasons["outside_editorial_scope"] =
              (summary.rejectReasons["outside_editorial_scope"] || 0) + 1;
          }
        }
      } catch (error) {
        endSource?.(error);
        summary.errors++;
        if (summary.failures.length < 50)
          summary.failures.push({
            sourceId: source.id,
            stage: "feed",
            code: rssFailureCode(error),
          });
      } finally {
        endSource?.();
      }
    };
    // Bound concurrent network work while giving the entire catalog a chance.
    let nextSource = 0;
    await Promise.all(
      Array.from({ length: Math.min(6, pending.length) }, async () => {
        while (nextSource < pending.length && Date.now() < deadline) {
          const source = pending[nextSource++];
          if (source) await inspectSource(source);
        }
      }),
    );
    queue.sort(
      (a, b) =>
        feedPriority(b.title, b.summary) - feedPriority(a.title, a.summary) ||
        (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0) ||
        a.url.localeCompare(b.url),
    );
    const candidates = planRssCandidates(
      queue,
      edition,
      (item) => feedPriority(item.title, item.summary),
      (item) => canonicalSourceUrl(item.url),
    );
    summary.candidatesAvailable = candidates.length;
    let articleFetches = 0;
    for (const item of candidates) {
      if (Date.now() > deadline || summary.published >= capacity) break;
      const endArticle = trace?.begin("article_process", { sourceId: item.source_id });
      try {
        const url = canonicalSourceUrl(item["url"]),
          hash = createHash("sha256").update(url).digest("hex");
        const { data: existing, error: queryError } = await step("article_dedup", () =>
          db.from("articles").select("id").eq("url_hash", hash).limit(1),
        );
        if (queryError) throw new Error("dedup_unavailable");
        if (existing?.length) {
          summary.duplicates++;
          continue;
        }
        // Keep bounded work, but rotate pending candidates on the next edition.
        if (articleFetches >= 15) {
          summary.skipped = "candidate_batch_limit";
          break;
        }
        summary.articleAttempts = ++articleFetches;
        const page = await step("article_fetch", () => sourceFetch(url), item.source_id);
        if (!/text\/html/i.test(page.contentType)) {
          summary.rejected++;
          continue;
        }
        const story = await step(
          "article_extract",
          async () => extractStory(page.body.toString("utf8"), url),
          item.source_id,
        );
        story.paragraphs = cleanNarrativeParagraphs(story.paragraphs);
        const imageCandidates = [
          ...new Set(
            [
              story.image,
              ...item.images,
              ...story.media.filter((asset) => asset.type === "image").map((asset) => asset.url),
            ].filter((value): value is string => Boolean(value)),
          ),
        ];
        if (!story.image) story.image = imageCandidates[0] || null;
        const date = Date.parse(item["published"] || story.published);
        const invalidStory = validateStory(story);
        if (
          invalidStory ||
          !Number.isFinite(date) ||
          date > now.getTime() + 300000 ||
          date < now.getTime() - 72 * 3600000
        ) {
          summary.rejected++;
          const reason = invalidStory || "invalid_date";
          summary.rejectReasons[reason] = (summary.rejectReasons[reason] || 0) + 1;
          continue;
        }
        const { data: titleMatch, error: titleError } = await step("title_dedup", () =>
          db.from("articles").select("id").eq("title_orig", story.title).limit(1),
        );
        if (titleError) throw new Error("dedup_unavailable");
        if (titleMatch?.length) {
          summary.duplicates++;
          continue;
        }
        const draft = await step(
          "compose",
          async () =>
            composeNarrative({
              title: story.title,
              paragraphs: story.paragraphs,
              sourceName: item.source_name,
              url,
            }),
          item.source_id,
        );
        if (!draft) {
          summary.rejected++;
          summary.rejectReasons["editorial_insufficient_material"] =
            (summary.rejectReasons["editorial_insufficient_material"] || 0) + 1;
          continue;
        }
        const editorialGuid = `rss-editorial-v1:${createHash("sha256").update(draft.fingerprint).digest("hex")}`;
        const { data: sameFacts, error: factsError } = await step("facts_dedup", () =>
          db.from("articles").select("id").eq("guid", editorialGuid).limit(1),
        );
        if (factsError) throw new Error("dedup_unavailable");
        if (sameFacts?.length) {
          summary.duplicates++;
          continue;
        }
        let coverUrl: string | null = null;
        for (const candidate of imageCandidates.slice(0, 4)) {
          if (Date.now() > deadline) break;
          try {
            const cover = await step(
              "cover_fetch",
              () => sourceFetch(candidate, 10_000_000),
              item.source_id,
            );
            if (/^image\/(jpeg|png|webp)/i.test(cover.contentType) && cover.body.length >= 15000) {
              coverUrl = candidate;
              break;
            }
          } catch {
            /* Try the next original-source image, never a stock substitute. */
          }
        }
        if (!coverUrl) {
          summary.rejected++;
          summary.rejectReasons["cover_unavailable"] =
            (summary.rejectReasons["cover_unavailable"] || 0) + 1;
          continue;
        }
        // Only include media explicitly embedded in the original article; no stock substitutions.
        const media: typeof story.media = [];
        for (const asset of story.media.filter((asset) => asset.url !== coverUrl)) {
          if (Date.now() > deadline) {
            summary.media_omitted++;
            continue;
          }
          if (asset.type === "image") {
            try {
              const result = await step(
                "media_fetch",
                () => sourceFetch(asset.url, 10_000_000),
                item.source_id,
              );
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
        const publicationTime = now.getTime() + Date.now() - started;
        if (publicationTime >= windowEnd) {
          summary.skipped = "window_changed";
          break;
        }
        const { error: insertError } = await step(
          "article_insert",
          () =>
            db.from("articles").insert({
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
                  method: draft.method,
                  evidence: draft.evidence,
                  facts: draft.facts,
                  source_guid: item["guid"] || url,
                },
              }),
              image_path: coverUrl,
              image_url: coverUrl,
              status: "published",
              published_at: Math.floor(date / 1000),
              fetched_at: Math.floor(publicationTime / 1000),
            }),
          item.source_id,
        );
        if (insertError) {
          if (insertError.code === "23505") summary.duplicates++;
          else throw new Error("insert_failed");
        } else summary.published++;
      } catch (error) {
        endArticle?.(error);
        summary.errors++;
        if (summary.failures.length < 50)
          summary.failures.push({
            sourceId: item.source_id,
            stage: "article",
            code: rssFailureCode(error),
          });
      } finally {
        endArticle?.();
      }
    }
    return summary;
  } finally {
    const { error } = await step("lock_release", () => db.rpc("release_portal_ingestion"));
    if (error) throw new Error("lock_release_failed");
  }
}
