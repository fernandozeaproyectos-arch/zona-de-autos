import { beforeRssDispatch, operationsContext } from "../operations/guard.server.ts";
import { randomUUID, createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { transaction } from "../cms/database.server.ts";
import { RssError, normalizeFeedUrl, type Feed } from "./model.ts";
import { parseSyndication, type ParsedItem } from "./parser.ts";
import type { FeedTransport, FeedResponse } from "./transport.server.ts";
import { normalizeEntry, NORMALIZER_VERSION } from "./normalization.ts";
interface Job {
  id: string;
  feed_id: string;
  feed_version: number;
  attempts: number;
  lease_token: string;
}
interface Claim {
  job: Job;
  feed: Feed;
}
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export async function enqueueDue(db: Pool, limit = 100): Promise<number> {
  return transaction(db, async (c) => {
    const feeds = (
      await c.query<{ id: string; lock_version: number }>(
        "SELECT id,lock_version FROM rss_feeds WHERE state='active' AND authorized AND next_poll_at<=now() ORDER BY priority DESC,next_poll_at,id FOR UPDATE SKIP LOCKED LIMIT $1",
        [Math.min(100, Math.max(1, limit))],
      )
    ).rows;
    let count = 0;
    for (const feed of feeds)
      count +=
        (
          await c.query(
            "INSERT INTO rss_jobs(feed_id,feed_version) VALUES($1,$2) ON CONFLICT DO NOTHING",
            [feed.id, feed.lock_version],
          )
        ).rowCount ?? 0;
    return count;
  });
}
async function runLog(
  c: PoolClient,
  claim: Claim,
  outcome: string,
  details: {
    status?: number;
    code?: string;
    seen?: number;
    added?: number;
    updated?: number;
    warnings?: number;
  },
  duration: number,
) {
  await c.query(
    "INSERT INTO rss_runs(feed_id,job_id,attempt,outcome,http_status,error_code,entries_seen,added,updated,warnings,duration_ms,request_url) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(job_id,attempt) DO NOTHING",
    [
      claim.feed.id,
      claim.job.id,
      claim.job.attempts,
      outcome,
      details.status ?? null,
      details.code ?? null,
      details.seen ?? 0,
      details.added ?? 0,
      details.updated ?? 0,
      details.warnings ?? 0,
      Math.max(0, Math.round(duration)),
      claim.feed.effective_url ?? claim.feed.url,
    ],
  );
}
export async function recoverExpired(db: Pool): Promise<number> {
  return transaction(db, async (c) => {
    const candidates = (
      await c.query<Job>(
        "SELECT * FROM rss_jobs WHERE state='running' AND lease_expires_at<now() ORDER BY lease_expires_at LIMIT 100",
      )
    ).rows;
    let recovered = 0;
    for (const candidate of candidates) {
      const feed = (
        await c.query<Feed>("SELECT * FROM rss_feeds WHERE id=$1 FOR UPDATE SKIP LOCKED", [
          candidate.feed_id,
        ])
      ).rows[0];
      if (!feed) continue;
      const job = (
        await c.query<Job>(
          "SELECT * FROM rss_jobs WHERE id=$1 AND state='running' AND lease_expires_at<now() FOR UPDATE SKIP LOCKED",
          [candidate.id],
        )
      ).rows[0];
      if (!job) continue;
      await c.query(
        "UPDATE rss_jobs SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END,available_at=now()+interval '30 seconds',lease_token=NULL,lease_expires_at=NULL,finished_at=CASE WHEN attempts>=3 THEN now() ELSE NULL END WHERE id=$1",
        [job.id],
      );
      await c.query(
        "UPDATE rss_feeds SET consecutive_errors=consecutive_errors+1,last_error_code='LEASE_EXPIRED',next_poll_at=now()+make_interval(mins=>frequency_minutes),last_checked_at=now() WHERE id=$1",
        [feed.id],
      );
      await c.query(
        "UPDATE rss_host_limits SET lease_token=NULL,lease_expires_at=NULL WHERE lease_token=$1",
        [job.lease_token],
      );
      await runLog(c, { job, feed }, "error", { code: "LEASE_EXPIRED" }, 0);
      recovered++;
    }
    return recovered;
  });
}
async function claimJob(db: Pool): Promise<Claim | null> {
  return transaction(db, async (c) => {
    const candidates = (
      await c.query<{ id: string; feed_id: string }>(
        "SELECT j.id,j.feed_id FROM rss_jobs j JOIN rss_feeds f ON f.id=j.feed_id WHERE j.state='pending' AND j.available_at<=now() ORDER BY f.priority DESC,j.available_at,j.id LIMIT 30",
      )
    ).rows;
    for (const candidate of candidates) {
      const feed = (
        await c.query<Feed>("SELECT * FROM rss_feeds WHERE id=$1 FOR UPDATE SKIP LOCKED", [
          candidate.feed_id,
        ])
      ).rows[0];
      if (!feed) continue;
      const job = (
        await c.query<Job>(
          "SELECT * FROM rss_jobs WHERE id=$1 AND state='pending' AND available_at<=now() FOR UPDATE SKIP LOCKED",
          [candidate.id],
        )
      ).rows[0];
      if (!job) continue;
      if (feed.state !== "active" || !feed.authorized || feed.lock_version !== job.feed_version) {
        await c.query("UPDATE rss_jobs SET state='cancelled',finished_at=now() WHERE id=$1", [
          job.id,
        ]);
        continue;
      }
      await c.query("INSERT INTO rss_host_limits(host) VALUES($1) ON CONFLICT DO NOTHING", [
        feed.host,
      ]);
      const host = await c.query(
        "SELECT host FROM rss_host_limits WHERE host=$1 AND next_allowed_at<=now() AND (lease_token IS NULL OR lease_expires_at<now()) FOR UPDATE SKIP LOCKED",
        [feed.host],
      );
      if (!host.rowCount) continue;
      if (!(await beforeRssDispatch(c, job.id, job.attempts + 1))) return null;
      const token = randomUUID();
      await c.query(
        "UPDATE rss_host_limits SET lease_token=$2,lease_expires_at=now()+interval '5 minutes',next_allowed_at=now()+interval '10 seconds' WHERE host=$1",
        [feed.host, token],
      );
      const running = (
        await c.query<Job>(
          "UPDATE rss_jobs SET state='running',attempts=attempts+1,lease_token=$2,lease_expires_at=now()+interval '5 minutes' WHERE id=$1 RETURNING *",
          [job.id, token],
        )
      ).rows[0]!;
      // Refresh once per normalizer version, using only the already authorized feed.
      // Historical items absent from the response remain explicitly unnormalized.
      if (feed.normalizer_version !== NORMALIZER_VERSION) {
        feed.etag = null;
        feed.last_modified = null;
      }
      return { job: running, feed };
    }
    return null;
  });
}
export function retryDelay(
  attempt: number,
  retryAfter?: string,
  now = Date.now(),
  jitter = Math.random(),
): number {
  const base = Math.min(86400, 30 * 2 ** Math.min(12, Math.max(0, attempt - 1)));
  let requested = 0;
  if (retryAfter) {
    if (/^\d+$/.test(retryAfter)) requested = Number(retryAfter);
    else {
      const parsed = Date.parse(retryAfter);
      if (Number.isFinite(parsed)) requested = Math.ceil((parsed - now) / 1000);
    }
  }
  return Math.min(
    86400,
    Math.max(10, Math.ceil(base * (1 + Math.max(0, Math.min(1, jitter)) * 0.1)), requested),
  );
}
async function persist(c: PoolClient, feed: Feed, items: ParsedItem[]) {
  let added = 0,
    updated = 0,
    warnings = 0;
  for (const entry of items) {
    const canonicalHash = digest(entry.url),
      externalKey = digest(entry.externalId);
    const knownKey = (
      await c.query<{ item_id: string }>(
        "SELECT item_id FROM rss_external_keys WHERE feed_id=$1 AND key_hash=$2",
        [feed.id, externalKey],
      )
    ).rows[0];
    const knownUrl = (
      await c.query<{ item_id: string }>(
        "SELECT item_id FROM rss_item_urls WHERE canonical_hash=$1",
        [canonicalHash],
      )
    ).rows[0];
    if (knownKey && knownUrl && knownKey.item_id !== knownUrl.item_id) {
      warnings++;
      continue;
    }
    let itemId = knownKey?.item_id ?? knownUrl?.item_id;
    if (!itemId)
      itemId = (
        await c.query<{ id: string }>(
          "INSERT INTO rss_items(canonical_hash,canonical_url,title,published_at) VALUES($1,$2,$3,$4) ON CONFLICT(canonical_hash) DO UPDATE SET last_seen_at=now() RETURNING id",
          [canonicalHash, entry.url, entry.title, entry.publishedAt],
        )
      ).rows[0]!.id;
    await c.query(
      "INSERT INTO rss_item_urls(canonical_hash,item_id,url) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [canonicalHash, itemId, entry.url],
    );
    await c.query(
      "INSERT INTO rss_external_keys(feed_id,key_hash,item_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [feed.id, externalKey, itemId],
    );
    const existed = (
      await c.query("SELECT 1 FROM rss_feed_items WHERE feed_id=$1 AND item_id=$2", [
        feed.id,
        itemId,
      ])
    ).rowCount;
    const normalization = normalizeEntry(entry, {
      source: {
        feedId: feed.id,
        medium: feed.medium,
        feedUrl: feed.effective_url ?? feed.url,
        itemUrl: entry.url,
        publishedAt: entry.publishedAt,
        observedAt: new Date().toISOString(),
        license: feed.license,
        feedVersion: feed.lock_version,
      },
      language: feed.language,
      allowSummaries: feed.authorized && feed.allow_summaries,
      summaryLimit: feed.summary_limit,
    });
    warnings += normalization.warnings.length;
    await c.query(
      "INSERT INTO rss_feed_items(feed_id,item_id,external_key,title,reported_url,published_at,summary,feed_url,normalization,normalized_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) ON CONFLICT(feed_id,item_id) DO UPDATE SET title=EXCLUDED.title,reported_url=EXCLUDED.reported_url,published_at=EXCLUDED.published_at,summary=EXCLUDED.summary,feed_url=EXCLUDED.feed_url,normalization=EXCLUDED.normalization,normalized_at=now(),last_seen_at=now()",
      [
        feed.id,
        itemId,
        externalKey,
        entry.title,
        entry.url,
        entry.publishedAt,
        feed.authorized && feed.allow_summaries ? entry.summary.slice(0, feed.summary_limit) : "",
        feed.effective_url ?? feed.url,
        JSON.stringify(normalization),
      ],
    );
    await c.query("UPDATE rss_items SET last_seen_at=now() WHERE id=$1", [itemId]);
    if (existed) updated++;
    else added++;
  }
  return { added, updated, warnings };
}
async function finish(
  db: Pool,
  claim: Claim,
  response: FeedResponse | null,
  errorCode: string | null,
  duration: number,
): Promise<void> {
  let parsed: ReturnType<typeof parseSyndication> | null = null;
  let redirect: string | null = null;
  let code = errorCode;
  if (response && !code) {
    try {
      if (response.status === 200)
        parsed = parseSyndication(
          response.body,
          claim.feed.effective_url ?? claim.feed.url,
          claim.feed.authorized && claim.feed.allow_summaries ? claim.feed.summary_limit : 0,
        );
      else if (response.status === 304) {
        if (!claim.feed.etag && !claim.feed.last_modified) throw new RssError("INVALID_304");
      } else if ([301, 302, 303, 307, 308].includes(response.status)) {
        redirect = normalizeFeedUrl(
          new URL(response.headers["location"] ?? "", claim.feed.effective_url ?? claim.feed.url)
            .href,
        );
        if (new URL(redirect).hostname !== claim.feed.host) throw new RssError("REDIRECT_REVIEW");
        if (claim.feed.redirect_count >= 3) throw new RssError("REDIRECT_LOOP");
      } else throw new RssError(`HTTP_${response.status}`);
    } catch (error) {
      code = error instanceof RssError ? error.code : "INVALID_XML";
    }
  }
  await transaction(db, async (c) => {
    // Short, serialized commits make canonical/GUID aliases consistent across concurrent workers.
    if (parsed) await c.query("SELECT pg_advisory_xact_lock(731903829)");
    const feed = (
      await c.query<Feed>("SELECT * FROM rss_feeds WHERE id=$1 FOR UPDATE", [claim.feed.id])
    ).rows[0]!;
    const job = (
      await c.query<Job>(
        "SELECT * FROM rss_jobs WHERE id=$1 AND state='running' AND lease_token=$2 AND lease_expires_at>now() FOR UPDATE",
        [claim.job.id, claim.job.lease_token],
      )
    ).rows[0];
    if (
      !job ||
      feed.state !== "active" ||
      !feed.authorized ||
      feed.lock_version !== claim.job.feed_version
    ) {
      if (job)
        await c.query(
          "UPDATE rss_jobs SET state='cancelled',finished_at=now(),lease_token=NULL,lease_expires_at=NULL WHERE id=$1",
          [job.id],
        );
      await runLog(c, claim, "cancelled", { code: "STALE_CONFIG" }, duration);
    } else if (code) {
      const delay = retryDelay(
        Math.max(job.attempts, feed.consecutive_errors + 1),
        response?.headers["retry-after"],
      );
      await c.query(
        "UPDATE rss_jobs SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END,available_at=now()+make_interval(secs=>$2),lease_token=NULL,lease_expires_at=NULL,finished_at=CASE WHEN attempts>=3 THEN now() ELSE NULL END WHERE id=$1",
        [job.id, delay],
      );
      await c.query(
        "UPDATE rss_feeds SET last_checked_at=now(),last_error_code=$2,consecutive_errors=consecutive_errors+1,next_poll_at=now()+make_interval(secs=>CASE WHEN $3 THEN greatest($4,frequency_minutes*60) ELSE $4 END) WHERE id=$1",
        [feed.id, code, job.attempts >= 3, delay],
      );
      if (response && [429, 503].includes(response.status))
        await c.query(
          "UPDATE rss_host_limits SET next_allowed_at=greatest(next_allowed_at,now()+make_interval(secs=>$2)) WHERE host=$1",
          [feed.host, delay],
        );
      await runLog(
        c,
        claim,
        "error",
        { code, ...(response ? { status: response.status } : {}) },
        duration,
      );
    } else {
      const counts = parsed
        ? await persist(c, feed, parsed.items)
        : { added: 0, updated: 0, warnings: 0 };
      const etag = response?.headers["etag"];
      const modified = response?.headers["last-modified"];
      await c.query(
        `UPDATE rss_feeds SET last_checked_at=now(),last_read_at=CASE WHEN $2 THEN now() ELSE last_read_at END,last_success_at=CASE WHEN $3 THEN last_success_at ELSE now() END,consecutive_errors=0,last_error_code=NULL,
    next_poll_at=now()+make_interval(secs=>CASE WHEN $3 THEN 10 ELSE frequency_minutes*60 END),
    effective_url=CASE WHEN $3 THEN $4 ELSE effective_url END,redirect_count=CASE WHEN $3 THEN redirect_count+1 ELSE 0 END,
    etag=CASE WHEN $3 THEN NULL WHEN $2 THEN $5 ELSE coalesce($5,etag) END,last_modified=CASE WHEN $3 THEN NULL WHEN $2 THEN $6 ELSE coalesce($6,last_modified) END,normalizer_version=CASE WHEN $2 THEN $7 ELSE normalizer_version END WHERE id=$1`,
        [
          feed.id,
          !!parsed,
          !!redirect,
          redirect,
          etag && etag.length <= 512 ? etag : null,
          modified && modified.length <= 128 && Number.isFinite(Date.parse(modified))
            ? modified
            : null,
          NORMALIZER_VERSION,
        ],
      );
      await c.query(
        "UPDATE rss_jobs SET state='completed',finished_at=now(),lease_token=NULL,lease_expires_at=NULL WHERE id=$1",
        [job.id],
      );
      await runLog(
        c,
        claim,
        redirect ? "redirect" : parsed ? "read" : "not_modified",
        {
          status: response?.status ?? 0,
          seen: parsed?.items.length ?? 0,
          ...counts,
          warnings: counts.warnings + (parsed?.skipped ?? 0),
        },
        duration,
      );
    }
    await c.query(
      "UPDATE rss_host_limits SET lease_token=NULL,lease_expires_at=NULL WHERE host=$1 AND lease_token=$2",
      [claim.feed.host, claim.job.lease_token],
    );
  });
}
export async function workOne(db: Pool, transport: FeedTransport): Promise<boolean> {
  const claim = await claimJob(db);
  if (!claim) return false;
  const started = performance.now();
  let response: FeedResponse | null = null;
  let code: string | null = null;
  try {
    const headers: Record<string, string> = {};
    if (claim.feed.etag) headers["If-None-Match"] = claim.feed.etag;
    if (claim.feed.last_modified) headers["If-Modified-Since"] = claim.feed.last_modified;
    response = await transport.get(claim.feed.effective_url ?? claim.feed.url, headers);
  } catch (error) {
    code = error instanceof RssError ? error.code : "NETWORK";
  }
  await finish(db, claim, response, code, performance.now() - started);
  return true;
}
export async function pollTick(db: Pool, transport: FeedTransport, maxJobs?: number) {
  const context = await transaction(db, (c) => operationsContext(c));
  const batch = Math.min(
    maxJobs ?? context.settings.rssJobsPerTick,
    context.settings.rssJobsPerTick,
  );
  const recovered = await recoverExpired(db);
  const enqueued = await enqueueDue(db);
  let processed = 0;
  while (processed < Math.min(20, Math.max(1, batch)) && (await workOne(db, transport)))
    processed++;
  return { recovered, enqueued, processed };
}
