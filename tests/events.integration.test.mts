import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import { createUser } from "../src/features/cms/service.server.ts";
import * as rss from "../src/features/rss/registry.server.ts";
import { workOne } from "../src/features/rss/worker.server.ts";
import * as events from "../src/features/events/service.server.ts";
import type { FeedInput } from "../src/features/rss/model.ts";
import { rssTlsFixture } from "./helpers/rss-tls.mjs";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `events_test_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex");
await test("editorial events use actual persisted RSS, permissions and audited decisions", async (t) => {
  await control.query(`CREATE SCHEMA ${schema}`);
  const fixture = await rssTlsFixture();
  t.after(async () => {
    await fixture.close();
    await db.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(
      readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
    );
  await bootstrap(db, "admin@example.test", "Fixture", password);
  const actor = (await login(db, "admin@example.test", password)).actor;
  await createUser(db, actor, {
    email: "writer@example.test",
    name: "Writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  const category = (await db.query("SELECT id FROM cms_terms WHERE slug='noticias'")).rows[0].id;
  const feed = (host: string): FeedInput => ({
    url: `https://${host}.example.test/events`,
    medium: `Fixture ${host}`,
    kind: "other",
    language: "es",
    country: "MX",
    categoryId: category,
    license: "Fixture permission",
    authorizationNote: "Fixture only",
    authorized: true,
    allowSummaries: false,
    summaryLimit: 0,
    trust: 80,
    state: "active",
    frequencyMinutes: 30,
    priority: 50,
  });
  const a = await rss.createFeed(db, actor, feed("events-a")),
    b = await rss.createFeed(db, actor, feed("events-b"));
  for (const id of [a, b]) {
    await rss.enqueueFeed(db, actor, id);
    await workOne(db, fixture.transport);
  }
  await t.test(
    "one event groups different URLs and multiple feeds, repeated analysis is idempotent",
    async () => {
      await events.analyzeEvents(db, actor);
      let board = await events.eventBoard(db, actor);
      assert.equal(board.events.length, 2);
      assert.equal(board.selectedCount, 3);
      const launch = board.events.find((e) => e.members.length === 2)!;
      assert.ok(launch);
      assert.equal(launch.members[0]!.item.sources.length, 2);
      assert.equal(launch.stale, false);
      const ids = board.events.map((e) => e.id).sort();
      await events.analyzeEvents(db, actor);
      board = await events.eventBoard(db, actor);
      assert.deepEqual(board.events.map((e) => e.id).sort(), ids);
      assert.equal(
        (await db.query("SELECT count(*)::int AS n FROM editorial_event_members")).rows[0].n,
        3,
      );
    },
  );
  await t.test("permissions and policy conflicts are enforced on server", async () => {
    await assert.rejects(events.eventBoard(db, writer), { code: "FORBIDDEN" });
    await assert.rejects(events.analyzeEvents(db, writer), { code: "FORBIDDEN" });
    const board = await events.eventBoard(db, actor);
    await assert.rejects(
      events.savePolicy(db, actor, {
        version: "999",
        settings: board.policy.settings,
        reason: "Fixture conflict",
      }),
      { code: "CONFLICT" },
    );
    await assert.rejects(
      events.savePolicy(db, actor, {
        version: board.policy.id,
        settings: {
          ...board.policy.settings,
          weights: { ...board.policy.settings.weights, mexico: 99 },
        },
        reason: "Invalid weights",
      }),
    );
  });
  await t.test(
    "manual split and merge persist after automatic regrouping and audit records exist",
    async () => {
      let board = await events.eventBoard(db, actor);
      const launch = board.events.find((e) => e.members.length === 2)!;
      const moved = await events.correctEvent(db, actor, {
        eventId: launch.id,
        version: launch.version,
        itemId: launch.members[1]!.item.id,
        targetEventId: null,
        targetVersion: null,
        reason: "Fixture separate editorial event",
      });
      await assert.rejects(
        events.correctEvent(db, actor, {
          eventId: launch.id,
          version: launch.version,
          itemId: launch.members[0]!.item.id,
          targetEventId: null,
          targetVersion: null,
          reason: "Stale correction",
        }),
        { code: "CONFLICT" },
      );
      await events.analyzeEvents(db, actor);
      board = await events.eventBoard(db, actor);
      assert.equal(board.events.length, 3);
      assert.ok(board.events.find((e) => e.id === moved.eventId)!.members[0]!.locked);
      const source = board.events.find((e) => e.id === moved.eventId)!,
        target = board.events.find((e) => e.id === launch.id)!;
      await events.correctEvent(db, actor, {
        eventId: source.id,
        version: source.version,
        itemId: source.members[0]!.item.id,
        targetEventId: target.id,
        targetVersion: target.version,
        reason: "Fixture merge back",
      });
      await events.analyzeEvents(db, actor);
      assert.equal((await events.eventBoard(db, actor)).events.length, 2);
    },
  );
  await t.test(
    "configurations and immutable score histories retain auditable snapshots",
    async () => {
      let board = await events.eventBoard(db, actor);
      const before = board.policy.id;
      await events.savePolicy(db, actor, {
        version: before,
        settings: { ...board.policy.settings, prioritizeAt: 99 },
        reason: "Fixture higher priority threshold",
      });
      board = await events.eventBoard(db, actor);
      assert.notEqual(board.policy.id, before);
      assert.ok(board.events.every((e) => e.stale && e.decision === "review"));
      await events.analyzeEvents(db, actor);
      board = await events.eventBoard(db, actor);
      const history = await events.eventHistory(db, actor, board.events[0]!.id);
      assert.ok(history.some((h) => h.policy_id === before));
      assert.ok(history.some((h) => h.policy_id === board.policy.id));
      await assert.rejects(db.query("UPDATE editorial_event_scores SET result='{}'"));
      await assert.rejects(db.query("DELETE FROM editorial_event_policies"));
      const chosen = board.events[0]!;
      await events.decideEvent(db, actor, {
        eventId: chosen.id,
        version: chosen.version,
        decision: "discarded",
        reason: "Fixture editorial discard",
      });
      await events.analyzeEvents(db, actor);
      assert.equal(
        (await events.eventBoard(db, actor)).events.find((e) => e.id === chosen.id)!.decision,
        "discarded",
      );
    },
  );
  await t.test(
    "canonical updates retain membership and emit update evidence without creating another note",
    async () => {
      fixture.state.version = 2;
      await db.query("UPDATE rss_host_limits SET next_allowed_at=now()-interval '1 second'");
      await rss.enqueueFeed(db, actor, a);
      await workOne(db, fixture.transport);
      await events.analyzeEvents(db, actor);
      const members = (await events.eventBoard(db, actor)).events.flatMap((e) => e.members);
      assert.equal(members.length, 3);
      assert.ok(members.some((m) => m.evidence.contentChanged === true));
      assert.ok(
        Number(
          (
            await db.query(
              "SELECT count(*) AS n FROM cms_audit WHERE action IN ('event_assignment','event_corrected','event_policy_changed','event_decision','events_analyzed')",
            )
          ).rows[0].n,
        ) >= 5,
      );
    },
  );
  await t.test(
    "source changes invalidate scores and revoked feeds disappear from current board",
    async () => {
      const old = (await rss.feedDetail(db, actor, a)).feed;
      await rss.updateFeed(db, actor, a, old.lock_version, { ...feed("events-a"), trust: 20 });
      assert.ok((await events.eventBoard(db, actor)).events.every((e) => e.stale));
      for (const id of [a, b]) {
        const f = (await rss.feedDetail(db, actor, id)).feed;
        await rss.updateFeed(db, actor, id, f.lock_version, {
          ...feed(id === a ? "events-a" : "events-b"),
          authorized: false,
          state: "disabled",
        });
      }
      assert.equal((await events.eventBoard(db, actor)).events.length, 0);
      assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
    },
  );
  await t.test("HTTP endpoints require real sessions, reviewer role and CSRF", async () => {
    process.env.CMS_DATABASE_URL = url.href;
    process.env.APP_ENV = "development";
    const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
    const req = async (path: string, options: RequestInit = {}) =>
      (await handleCmsRequest(new Request(`http://localhost/api/cms${path}`, options)))!;
    assert.equal((await req("/events")).status, 401);
    const sign = await req("/login", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ email: "writer@example.test", password }),
    });
    const cookie = sign.headers.get("set-cookie")!.split(";")[0]!;
    assert.equal((await req("/events", { headers: { Cookie: cookie } })).status, 403);
    assert.equal(
      (
        await req("/events/analyze", {
          method: "POST",
          headers: { Cookie: cookie, Origin: "https://wrong.example" },
          body: "{}",
        })
      ).status,
      403,
    );
    const { getCmsPool } = await import("../src/features/cms/database.server.ts");
    await getCmsPool().end();
  });
});
