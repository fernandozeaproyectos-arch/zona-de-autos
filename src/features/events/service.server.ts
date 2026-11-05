import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import {
  ALGORITHM,
  policySchema,
  matchItems,
  scoreEvent,
  type EventItem,
  type ItemSource,
  type Policy,
  type Score,
  type Decision,
} from "./engine.ts";
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
interface EventRow {
  id: string;
  anchor_item_id: string;
  manual_decision: Decision | null;
  decision_reason: string | null;
  lock_version: number;
}
interface Member {
  item_id: string;
  event_id: string;
  manual_lock: boolean;
  relation: string;
  fingerprint: string;
  evidence: Record<string, unknown>;
}
interface PolicyRow {
  id: string;
  settings: Policy;
}
async function reviewer(c: PoolClient, actor: Actor) {
  const current = await requireActiveActor(c, actor);
  if (!isReviewer(current.role))
    throw new CmsError(403, "FORBIDDEN", "Solo el equipo revisor puede gestionar acontecimientos.");
  return current;
}
async function lock(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(731903831)");
}
async function policy(c: PoolClient): Promise<PolicyRow> {
  const row = (
    await c.query("SELECT id::text,settings FROM editorial_event_policies ORDER BY id DESC LIMIT 1")
  ).rows[0];
  return { ...row, settings: policySchema.parse(row.settings) };
}
async function loadInputs(c: PoolClient) {
  // Cap unique items, then load all eligible sources for those items (never partial source sets).
  const eligible =
    "f.authorized AND f.state IN ('active','paused') AND s.normalization IS NOT NULL";
  const count = Number(
    (
      await c.query(
        `SELECT count(DISTINCT s.item_id) AS n FROM rss_feed_items s JOIN rss_feeds f ON f.id=s.feed_id WHERE ${eligible}`,
      )
    ).rows[0].n,
  );
  const rows = (
    await c.query(
      `WITH selected AS (SELECT s.item_id,max(s.last_seen_at) AS seen FROM rss_feed_items s JOIN rss_feeds f ON f.id=s.feed_id WHERE ${eligible} GROUP BY s.item_id ORDER BY seen DESC,s.item_id LIMIT 500) SELECT s.item_id,i.canonical_url,s.reported_url,s.feed_url,s.title,s.published_at,s.first_seen_at,jsonb_build_object('entities',s.normalization->'entities','tags',s.normalization->'tags','updatedDate',s.normalization->'updatedDate','version',s.normalization->'version') AS normalization,f.id AS feed_id,f.medium,f.host,f.country,f.trust,t.slug AS topic FROM selected x JOIN rss_feed_items s ON s.item_id=x.item_id JOIN rss_items i ON i.id=s.item_id JOIN rss_feeds f ON f.id=s.feed_id JOIN cms_terms t ON t.id=f.category_id WHERE ${eligible} ORDER BY s.first_seen_at,s.item_id,f.id`,
    )
  ).rows;
  const items = new Map<string, EventItem>();
  for (const r of rows) {
    const source: ItemSource = {
      feedId: r.feed_id,
      medium: r.medium,
      host: r.host,
      country: r.country,
      trust: r.trust,
      topic: r.topic,
      url: r.reported_url,
      feedUrl: r.feed_url,
      normalized: r.normalization,
      title: r.title,
      publishedAt: r.published_at?.toISOString() ?? null,
      firstSeenAt: r.first_seen_at.toISOString(),
    };
    let item = items.get(r.item_id);
    if (!item) {
      item = { id: r.item_id, url: r.canonical_url, sources: [] };
      items.set(r.item_id, item);
    }
    item.sources.push(source);
  }
  return { items: [...items.values()], count };
}
function fingerprint(item: EventItem) {
  return hash(
    item.sources.map((s) => ({
      feedId: s.feedId,
      title: s.title,
      published: s.publishedAt,
      updated: s.normalized.updatedDate?.utc,
      entities: s.normalized.entities,
      tags: s.normalized.tags,
    })),
  );
}
async function state(c: PoolClient) {
  return {
    events: (await c.query<EventRow>("SELECT * FROM editorial_events ORDER BY created_at,id")).rows,
    members: (await c.query<Member>("SELECT * FROM editorial_event_members ORDER BY item_id")).rows,
  };
}
function signature(items: EventItem[], members: Member[]) {
  return hash({
    items,
    members: members.map((m) => ({
      item: m.item_id,
      event: m.event_id,
      locked: m.manual_lock,
      relation: m.relation,
      fingerprint: m.fingerprint,
    })),
  });
}
export interface BoardEvent {
  id: string;
  version: number;
  title: string;
  manualDecision: Decision | null;
  manualReason: string | null;
  decision: Decision;
  score: Score | null;
  scoredAt: string | null;
  stale: boolean;
  members: {
    item: EventItem;
    relation: string;
    locked: boolean;
    evidence: Record<string, unknown>;
  }[];
}
export interface EventBoard {
  policy: PolicyRow;
  events: BoardEvent[];
  eligibleCount: number;
  selectedCount: number;
  truncated: boolean;
  history: {
    id: string;
    algorithm: string;
    evaluated_at: string;
    policy_id: string;
    item_count: number;
    eligible_count: number;
  }[];
}
export async function eventBoard(db: Pool, actor: Actor): Promise<EventBoard> {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    const p = await policy(c),
      data = await loadInputs(c),
      s = await state(c);
    const runs = (
      await c.query(
        "SELECT id,algorithm,evaluated_at,policy_id::text,item_count,eligible_count,input_hash FROM editorial_event_runs ORDER BY created_at DESC,id DESC LIMIT 20",
      )
    ).rows;
    const scores = (
      await c.query(
        "SELECT DISTINCT ON(event_id) event_id,result,run_id FROM editorial_event_scores ORDER BY event_id,id DESC",
      )
    ).rows;
    const currentHash = signature(data.items, s.members),
      latest = runs[0];
    const stale =
      !latest ||
      latest.policy_id !== p.id ||
      latest.input_hash !== currentHash ||
      Date.now() - new Date(latest.evaluated_at).getTime() > 3600000;
    const selected = new Map(data.items.map((i) => [i.id, i]));
    const events = s.events
      .map((e) => {
        const members = s.members
          .filter((m) => m.event_id === e.id && selected.has(m.item_id))
          .map((m) => ({
            item: selected.get(m.item_id)!,
            relation: m.relation,
            locked: m.manual_lock,
            evidence: m.evidence,
          }));
        const score = scores.find((x) => x.event_id === e.id);
        const scoreRun = runs.find((r) => r.id === score?.run_id);
        const outdated = stale || score?.run_id !== latest?.id;
        return {
          id: e.id,
          version: e.lock_version,
          title: members[0]?.item.sources[0]?.title ?? "Sin fuentes autorizadas",
          manualDecision: e.manual_decision,
          manualReason: e.decision_reason,
          decision:
            e.manual_decision ?? (outdated ? "review" : (score?.result.decision ?? "review")),
          score: score?.result ?? null,
          scoredAt: scoreRun?.evaluated_at ? new Date(scoreRun.evaluated_at).toISOString() : null,
          stale: outdated,
          members,
        } as BoardEvent;
      })
      .filter((e) => e.members.length)
      .sort(
        (a, b) =>
          ({ prioritized: 3, review: 2, discarded: 1 })[b.decision] -
            { prioritized: 3, review: 2, discarded: 1 }[a.decision] ||
          (b.score?.total ?? 0) - (a.score?.total ?? 0) ||
          a.id.localeCompare(b.id),
      );
    return {
      policy: p,
      events,
      eligibleCount: data.count,
      selectedCount: data.items.length,
      truncated: data.count > data.items.length,
      history: runs.map(({ input_hash: _unused, ...run }) => run),
    };
  });
}
export async function analyzeEvents(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const p = await policy(c),
      data = await loadInputs(c),
      s = await state(c);
    const byId = new Map(data.items.map((i) => [i.id, i]));
    const old = new Map(s.members.map((m) => [m.item_id, m]));
    const groups = new Map<string, EventItem[]>();
    const used = new Set<string>();
    // Manual corrections are seeded first and survive all subsequent recalculations.
    for (const m of s.members)
      if (m.manual_lock && byId.has(m.item_id)) {
        const group = groups.get(m.event_id) ?? [];
        group.push(byId.get(m.item_id)!);
        groups.set(m.event_id, group);
        used.add(m.event_id);
      }
    const assigned: Member[] = [];
    for (const item of data.items) {
      const previous = old.get(item.id);
      let eventId = previous?.manual_lock ? previous.event_id : null;
      let relation = previous?.relation ?? "new";
      let evidence: Record<string, unknown> = { reason: "new_event", algorithm: ALGORITHM };
      if (!eventId) {
        const candidates = [...groups]
          .map(([id, items]) => ({ id, result: matchItems(item, items[0]!, p.settings) }))
          .sort((a, b) => b.result.similarity - a.result.similarity || a.id.localeCompare(b.id));
        const matches = candidates.filter((m) => m.result.accepted);
        if (candidates.length)
          evidence = {
            reason: "no_compatible_event",
            algorithm: ALGORITHM,
            closest: candidates.slice(0, 3),
          };
        const best = matches[0];
        if (best) {
          eventId = best.id;
          relation = best.result.relation;
          evidence = { ...best.result, algorithm: ALGORITHM };
        } else if (previous && !used.has(previous.event_id)) {
          eventId = previous.event_id;
        } else {
          eventId = (
            await c.query("INSERT INTO editorial_events(anchor_item_id) VALUES($1) RETURNING id", [
              item.id,
            ])
          ).rows[0].id;
        }
        const group = groups.get(eventId!) ?? [];
        group.push(item);
        groups.set(eventId!, group);
        used.add(eventId!);
      } else evidence = { ...previous!.evidence, reason: "manual_group_preserved" };
      const fp = fingerprint(item);
      if (previous && previous.fingerprint !== fp) {
        evidence = { ...evidence, contentChanged: true };
        if (!previous.manual_lock) relation = "update";
      }
      const member = {
        item_id: item.id,
        event_id: eventId!,
        manual_lock: previous?.manual_lock ?? false,
        relation,
        fingerprint: fp,
        evidence,
      };
      assigned.push(member);
      await c.query(
        "INSERT INTO editorial_event_members(item_id,event_id,manual_lock,relation,fingerprint,evidence) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(item_id) DO UPDATE SET event_id=EXCLUDED.event_id,relation=EXCLUDED.relation,fingerprint=EXCLUDED.fingerprint,evidence=EXCLUDED.evidence,updated_at=now()",
        [item.id, eventId, member.manual_lock, relation, fp, JSON.stringify(evidence)],
      );
      if (!previous || previous.event_id !== eventId || previous.fingerprint !== fp) {
        await c.query(
          "UPDATE editorial_events SET lock_version=lock_version+1 WHERE id=ANY($1::uuid[])",
          [[eventId, ...(previous ? [previous.event_id] : [])]],
        );
        await recordCmsAudit(c, current, null, null, "event_assignment", {
          itemId: item.id,
          from: previous?.event_id ?? null,
          to: eventId,
          relation,
          evidence,
        });
      }
    }
    const now = new Date(),
      finalState = await state(c),
      run = (
        await c.query(
          "INSERT INTO editorial_event_runs(policy_id,algorithm,input_hash,evaluated_at,item_count,eligible_count,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
          [
            p.id,
            ALGORITHM,
            signature(data.items, finalState.members),
            now,
            data.items.length,
            data.count,
            current.id,
          ],
        )
      ).rows[0].id;
    const topics = new Map<string, number>();
    for (const items of groups.values()) {
      const t = items[0]!.sources[0]!.topic;
      topics.set(t, (topics.get(t) ?? 0) + 1);
    }
    for (const [eventId, items] of groups) {
      const repetitions = assigned.filter(
        (m) => m.event_id === eventId && m.relation === "republication",
      ).length;
      const result = scoreEvent(items, p.settings, now, topics, groups.size, repetitions);
      await c.query("INSERT INTO editorial_event_scores(event_id,run_id,result) VALUES($1,$2,$3)", [
        eventId,
        run,
        JSON.stringify(result),
      ]);
    }
    await recordCmsAudit(c, current, null, null, "events_analyzed", {
      runId: run,
      policyId: p.id,
      selected: data.items.length,
      eligible: data.count,
    });
    return { runId: run, events: groups.size, selected: data.items.length, eligible: data.count };
  });
}
export async function savePolicy(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      version: z.string().regex(/^\d+$/),
      settings: policySchema,
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const old = await policy(c);
    if (old.id !== data.version)
      throw new CmsError(409, "CONFLICT", "La política cambió; recarga.");
    const id = (
      await c.query(
        "INSERT INTO editorial_event_policies(settings,created_by) VALUES($1,$2) RETURNING id::text",
        [JSON.stringify(data.settings), current.id],
      )
    ).rows[0].id;
    await recordCmsAudit(c, current, null, null, "event_policy_changed", {
      from: old.id,
      to: id,
      reason: data.reason,
      settings: data.settings,
    });
  });
}
export async function eventHistory(db: Pool, actor: Actor, id: string) {
  const visible = (await eventBoard(db, actor)).events.some((e) => e.id === id);
  if (!visible) throw new CmsError(404, "NOT_FOUND", "Acontecimiento no disponible.");
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    return (
      await c.query(
        "SELECT s.id::text,s.result,r.algorithm,r.evaluated_at,p.id::text AS policy_id,p.settings FROM editorial_event_scores s JOIN editorial_event_runs r ON r.id=s.run_id JOIN editorial_event_policies p ON p.id=r.policy_id WHERE s.event_id=$1 ORDER BY s.id DESC LIMIT 50",
        [id],
      )
    ).rows;
  });
}
export async function correctEvent(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      eventId: z.string().uuid(),
      version: z.number().int().positive(),
      itemId: z.string().uuid(),
      targetEventId: z.string().uuid().nullable(),
      targetVersion: z.number().int().positive().nullable(),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const source = (
      await c.query<EventRow>("SELECT * FROM editorial_events WHERE id=$1 FOR UPDATE", [
        data.eventId,
      ])
    ).rows[0];
    if (!source || source.lock_version !== data.version)
      throw new CmsError(409, "CONFLICT", "El acontecimiento cambió; recarga.");
    const m = (
      await c.query<Member>(
        "SELECT * FROM editorial_event_members WHERE item_id=$1 AND event_id=$2",
        [data.itemId, data.eventId],
      )
    ).rows[0];
    if (!m) throw new CmsError(404, "NOT_FOUND", "Elemento no encontrado.");
    const allowed = (await loadInputs(c)).items.some((i) => i.id === data.itemId);
    if (!allowed)
      throw new CmsError(
        403,
        "SOURCE_UNAVAILABLE",
        "La fuente ya no está disponible para este análisis.",
      );
    let target = data.targetEventId;
    if (target) {
      const t = (
        await c.query<EventRow>("SELECT * FROM editorial_events WHERE id=$1 FOR UPDATE", [target])
      ).rows[0];
      if (!t || t.lock_version !== data.targetVersion || target === data.eventId)
        throw new CmsError(409, "CONFLICT", "El destino cambió o no es válido.");
    } else
      target = (
        await c.query("INSERT INTO editorial_events(anchor_item_id) VALUES($1) RETURNING id", [
          data.itemId,
        ])
      ).rows[0].id;
    await c.query(
      "UPDATE editorial_event_members SET manual_lock=true WHERE event_id=ANY($1::uuid[])",
      [[data.eventId, target]],
    );
    await c.query(
      "UPDATE editorial_event_members SET event_id=$2,manual_lock=true,relation='manual',evidence=$3,updated_at=now() WHERE item_id=$1",
      [data.itemId, target, JSON.stringify({ reason: "manual_correction", actorId: current.id })],
    );
    await c.query(
      "UPDATE editorial_events SET lock_version=lock_version+1 WHERE id=ANY($1::uuid[])",
      [[data.eventId, target]],
    );
    await recordCmsAudit(c, current, null, null, "event_corrected", {
      itemId: data.itemId,
      from: data.eventId,
      to: target,
      reason: data.reason,
    });
    return { eventId: target };
  });
}
export async function decideEvent(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      eventId: z.string().uuid(),
      version: z.number().int().positive(),
      decision: z.enum(["prioritized", "review", "discarded"]).nullable(),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const changed = await c.query(
      "UPDATE editorial_events SET manual_decision=$3,decision_reason=$4,lock_version=lock_version+1 WHERE id=$1 AND lock_version=$2 RETURNING id",
      [data.eventId, data.version, data.decision, data.reason],
    );
    if (!changed.rowCount)
      throw new CmsError(409, "CONFLICT", "El acontecimiento cambió; recarga.");
    if (data.decision)
      await c.query("UPDATE editorial_event_members SET manual_lock=true WHERE event_id=$1", [
        data.eventId,
      ]);
    await recordCmsAudit(c, current, null, null, "event_decision", {
      eventId: data.eventId,
      decision: data.decision,
      reason: data.reason,
    });
  });
}
