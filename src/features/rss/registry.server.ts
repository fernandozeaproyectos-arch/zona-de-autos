import { z } from "zod";
import type { Pool, PoolClient } from "pg";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import {
  feedInput,
  sourceCandidates,
  type Feed,
  type FeedInput,
  type FeedDetail,
  RssError,
} from "./model.ts";
import { parseCsv, parseOpml, type ImportRow } from "./parser.ts";
async function reviewer(c: PoolClient, actor: Actor) {
  const current = await requireActiveActor(c, actor);
  if (!isReviewer(current.role))
    throw new CmsError(403, "FORBIDDEN", "Solo el equipo revisor puede administrar RSS.");
  return current;
}
const selectFeed =
  "SELECT f.*,(SELECT count(*)::int FROM rss_feed_items fi WHERE fi.feed_id=f.id) AS item_count,(SELECT count(*)::int FROM rss_jobs j WHERE j.feed_id=f.id AND j.state IN ('pending','running')) AS pending_jobs FROM rss_feeds f";
async function insert(c: PoolClient, actor: Actor, data: FeedInput): Promise<string> {
  await c.query("SELECT pg_advisory_xact_lock(731903830)");
  if (Number((await c.query("SELECT count(*) AS total FROM rss_feeds")).rows[0].total) >= 500)
    throw new CmsError(400, "CATALOG_LIMIT", "El catálogo admite hasta 500 feeds.");
  if (
    !(await c.query("SELECT id FROM cms_terms WHERE id=$1 AND kind='category'", [data.categoryId]))
      .rowCount
  )
    throw new CmsError(400, "VALIDATION", "Categoría no válida.");
  const id = (
    await c.query<{ id: string }>(
      "INSERT INTO rss_feeds(url,host,medium,kind,language,country,category_id,license,authorization_note,authorized,allow_summaries,summary_limit,trust,state,frequency_minutes,priority,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id",
      [
        data.url,
        new URL(data.url).hostname,
        data.medium,
        data.kind,
        data.language,
        data.country,
        data.categoryId,
        data.license,
        data.authorizationNote,
        data.authorized,
        data.allowSummaries,
        data.summaryLimit,
        data.trust,
        data.state,
        data.frequencyMinutes,
        data.priority,
        actor.id,
      ],
    )
  ).rows[0]!.id;
  await recordCmsAudit(c, actor, null, null, "rss_feed_created", { feedId: id, state: data.state });
  return id;
}
export async function listFeeds(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    return {
      feeds: (await c.query<Feed>(`${selectFeed} ORDER BY f.priority DESC,f.medium,f.id LIMIT 500`))
        .rows,
      categories: (
        await c.query("SELECT id,name,slug FROM cms_terms WHERE kind='category' ORDER BY name")
      ).rows,
      candidates: sourceCandidates,
    };
  });
}
export async function createFeed(db: Pool, actor: Actor, input: unknown): Promise<string> {
  const data = feedInput.parse(input);
  return transaction(db, async (c) => insert(c, await reviewer(c, actor), data));
}
export async function updateFeed(
  db: Pool,
  actor: Actor,
  id: string,
  version: number,
  input: unknown,
): Promise<void> {
  const data = feedInput.parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    const old = (await c.query<Feed>("SELECT * FROM rss_feeds WHERE id=$1 FOR UPDATE", [id]))
      .rows[0];
    if (!old) throw new CmsError(404, "NOT_FOUND", "Feed no encontrado.");
    if (old.lock_version !== version)
      throw new CmsError(409, "CONFLICT", "El feed cambió. Recarga antes de guardar.");
    if (
      !(
        await c.query("SELECT id FROM cms_terms WHERE id=$1 AND kind='category'", [data.categoryId])
      ).rowCount
    )
      throw new CmsError(400, "VALIDATION", "Categoría no válida.");
    const changedUrl = old.url !== data.url;
    if (changedUrl && data.authorized)
      throw new CmsError(
        400,
        "REAUTHORIZE",
        "Cambiar la URL requiere guardar como pendiente y autorizar de nuevo.",
      );
    await c.query(
      `UPDATE rss_feeds SET url=$2,host=$3,medium=$4,kind=$5,language=$6,country=$7,category_id=$8,license=$9,authorization_note=$10,authorized=$11,allow_summaries=$12,summary_limit=$13,trust=$14,state=$15,frequency_minutes=$16,priority=$17,lock_version=lock_version+1,updated_at=now(),next_poll_at=now(),etag=CASE WHEN $18 THEN NULL ELSE etag END,last_modified=CASE WHEN $18 THEN NULL ELSE last_modified END,effective_url=CASE WHEN $19 THEN NULL ELSE effective_url END,redirect_count=0,last_read_at=CASE WHEN $19 THEN NULL ELSE last_read_at END,last_success_at=CASE WHEN $19 THEN NULL ELSE last_success_at END WHERE id=$1`,
      [
        id,
        data.url,
        new URL(data.url).hostname,
        data.medium,
        data.kind,
        data.language,
        data.country,
        data.categoryId,
        data.license,
        data.authorizationNote,
        data.authorized,
        data.allowSummaries,
        data.summaryLimit,
        data.trust,
        data.state,
        data.frequencyMinutes,
        data.priority,
        changedUrl ||
          old.authorized !== data.authorized ||
          old.allow_summaries !== data.allowSummaries ||
          old.summary_limit !== data.summaryLimit,
        changedUrl,
      ],
    );
    await c.query(
      "UPDATE rss_jobs SET state='cancelled',lease_token=NULL,lease_expires_at=NULL,finished_at=now() WHERE feed_id=$1 AND state IN ('pending','running')",
      [id],
    );
    if (!data.authorized || !data.allowSummaries)
      await c.query("UPDATE rss_feed_items SET summary='' WHERE feed_id=$1", [id]);
    else
      await c.query("UPDATE rss_feed_items SET summary=left(summary,$2) WHERE feed_id=$1", [
        id,
        data.summaryLimit,
      ]);
    // Rights revocation must also remove the copy held in normalized facts.
    await c.query(
      `UPDATE rss_feed_items SET normalization=jsonb_set(normalization,'{facts}',coalesce((SELECT jsonb_agg(CASE WHEN fact->>'field'='summary' THEN jsonb_set(fact,'{value}',to_jsonb(left(fact->>'value',$3))) ELSE fact END) FROM jsonb_array_elements(normalization->'facts') fact WHERE fact->>'field'<>'summary' OR $2),'[]'::jsonb)) WHERE feed_id=$1 AND normalization IS NOT NULL`,
      [id, data.authorized && data.allowSummaries, data.summaryLimit],
    );
    await recordCmsAudit(c, current, null, null, "rss_feed_updated", {
      feedId: id,
      from: old.state,
      fromUrl: old.url,
      toUrl: data.url,
      to: data.state,
      authorized: data.authorized,
      allowSummaries: data.allowSummaries,
    });
  });
}
export async function feedDetail(db: Pool, actor: Actor, id: string): Promise<FeedDetail> {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    const feed = (await c.query<Feed>(`${selectFeed} WHERE f.id=$1`, [id])).rows[0];
    if (!feed) throw new CmsError(404, "NOT_FOUND", "Feed no encontrado.");
    return {
      feed,
      items: (
        await c.query(
          "SELECT s.item_id,s.title,i.canonical_url,s.reported_url,s.feed_url,s.published_at,s.summary,s.normalization,s.normalized_at,s.first_seen_at,s.last_seen_at FROM rss_feed_items s JOIN rss_items i ON i.id=s.item_id WHERE s.feed_id=$1 ORDER BY s.last_seen_at DESC,s.item_id DESC LIMIT 100",
          [id],
        )
      ).rows,
      runs: (
        await c.query("SELECT * FROM rss_runs WHERE feed_id=$1 ORDER BY id DESC LIMIT 100", [id])
      ).rows,
    };
  });
}
export async function enqueueFeed(db: Pool, actor: Actor, id: string): Promise<void> {
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    const feed = (await c.query<Feed>("SELECT * FROM rss_feeds WHERE id=$1 FOR UPDATE", [id]))
      .rows[0];
    if (!feed) throw new CmsError(404, "NOT_FOUND", "Feed no encontrado.");
    if (feed.state !== "active" || !feed.authorized)
      throw new CmsError(400, "NOT_AUTHORIZED", "Activa y autoriza el feed antes de leerlo.");
    await c.query(
      "INSERT INTO rss_jobs(feed_id,feed_version) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [id, feed.lock_version],
    );
    await recordCmsAudit(c, current, null, null, "rss_poll_requested", { feedId: id });
  });
}
export async function importFeeds(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      format: z.enum(["csv", "opml"]),
      text: z.string().min(1).max(500000),
      preview: z.boolean(),
      defaults: z
        .object({
          categoryId: z.string().uuid(),
          language: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
          country: z.string().regex(/^[A-Z]{2}$/),
        })
        .strict(),
    })
    .strict()
    .parse(input);
  let rows: ImportRow[];
  try {
    rows = data.format === "csv" ? parseCsv(data.text) : parseOpml(data.text);
  } catch (error) {
    throw new CmsError(
      400,
      error instanceof RssError ? error.code : "INVALID_IMPORT",
      "Archivo de importación inválido. Revisa formato, tamaño y columnas.",
    );
  }
  if (!rows.length) throw new CmsError(400, "EMPTY_IMPORT", "El archivo no contiene feeds.");
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    const categories = (
      await c.query<{ id: string; slug: string }>(
        "SELECT id,slug FROM cms_terms WHERE kind='category'",
      )
    ).rows;
    const parsed = rows.map((row, index) => {
      const categoryId = row.category
        ? categories.find((cat) => cat.slug === row.category)?.id
        : data.defaults.categoryId;
      if (!categoryId)
        throw new CmsError(400, "INVALID_IMPORT", `Categoría desconocida en fila ${index + 1}.`);
      const result = feedInput.safeParse({
        url: row.url,
        medium: row.medium,
        kind: row.kind || "other",
        language: row.language || data.defaults.language,
        country: row.country || data.defaults.country,
        categoryId,
        license: row.license || "Pendiente de revisión",
        authorizationNote: "",
        authorized: false,
        allowSummaries: false,
        summaryLimit: 0,
        trust: row.trust ? Number(row.trust) : 50,
        state: "pending",
        frequencyMinutes: row.frequency_minutes ? Number(row.frequency_minutes) : 30,
        priority: row.priority ? Number(row.priority) : 50,
      });
      if (!result.success)
        throw new CmsError(400, "INVALID_IMPORT", `Datos inválidos en fila ${index + 1}.`);
      return result.data;
    });
    const urls = parsed.map((feed) => feed.url);
    if (new Set(urls).size !== urls.length)
      throw new CmsError(400, "INVALID_IMPORT", "Hay URLs duplicadas dentro del archivo.");
    const existing = new Set(
      (
        await c.query<{ url: string }>("SELECT url FROM rss_feeds WHERE url=ANY($1::text[])", [
          urls,
        ])
      ).rows.map((row) => row.url),
    );
    if (!data.preview) {
      for (const feed of parsed) if (!existing.has(feed.url)) await insert(c, current, feed);
      await recordCmsAudit(c, current, null, null, "rss_imported", {
        format: data.format,
        count: parsed.length - existing.size,
      });
    }
    return {
      rows: parsed.map((feed) => ({
        url: feed.url,
        medium: feed.medium,
        duplicate: existing.has(feed.url),
      })),
      created: data.preview ? 0 : parsed.length - existing.size,
      duplicates: existing.size,
      preview: data.preview,
    };
  });
}
