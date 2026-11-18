import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ingestRss } from "./rss-engine.server";
export async function runRssFromOperations(
  sourceIds: number[],
  limit: number,
  settings: Record<string, string | undefined>,
) {
  const { data: sources, error } = await supabaseAdmin
    .from("sources")
    .select("id,url")
    .in("id", sourceIds);
  if (error) throw new Error("rss_sources_unavailable");
  if (!sources || sources.length !== sourceIds.length) throw new Error("rss_source_not_found");
  const hosts = new Set<string>();
  for (const source of sources) {
    const url = new URL(source.url);
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Error("rss_source_invalid");
    hosts.add(url.hostname);
  }
  // Explicit, authenticated one-shot execution, not a persistent cron activation.
  return ingestRss(
    supabaseAdmin,
    { ...settings, NEWS_RSS_ENABLED: "true", NEWS_RSS_ALLOWED_HOSTS: [...hosts].join(",") },
    new Date(),
    { sourceIds, maxPublications: limit },
  );
}
