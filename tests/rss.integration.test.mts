import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import { createUser } from "../src/features/cms/service.server.ts";
import * as rss from "../src/features/rss/registry.server.ts";
import {
  enqueueDue,
  workOne,
  recoverExpired,
  retryDelay,
} from "../src/features/rss/worker.server.ts";
import { SafeHttpsTransport, isPublicAddress } from "../src/features/rss/transport.server.ts";
import type { FeedInput, Feed } from "../src/features/rss/model.ts";
import { rssTlsFixture } from "./helpers/rss-tls.mjs";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("An isolated CMS_TEST_DATABASE_URL ending in _test is required");
const schema = `rss_test_${randomBytes(8).toString("hex")}`;
const connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url });
const db = new pg.Pool({ connectionString: connection.href });
const password = randomBytes(24).toString("hex");
await test("RSS registry and scheduled ingestion with PostgreSQL and verified local TLS", async (t) => {
  await control.query(`CREATE SCHEMA ${schema}`);
  const fixture = await rssTlsFixture();
  t.after(async () => {
    await fixture.close();
    await db.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((file) => file.endsWith(".sql"))
    .sort())
    await db.query(
      readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
    );
  await bootstrap(db, "admin@example.test", "Fixture RSS administrator", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  const category = (await db.query("SELECT id FROM cms_terms WHERE slug='noticias'")).rows[0].id;
  const input = (host: string, path = "/rss", patch: Partial<FeedInput> = {}): FeedInput => ({
    url: `https://${host}.example.test${path}`,
    medium: `FIXTURE ${host}`,
    kind: "other",
    language: "es",
    country: "CO",
    categoryId: category,
    license: "Fixture permission; isolated tests only",
    authorizationNote: "Authorized fixture for tests only",
    authorized: true,
    allowSummaries: true,
    summaryLimit: 24,
    trust: 50,
    state: "active",
    frequencyMinutes: 30,
    priority: 50,
    ...patch,
  });
  const values = new Map<string, FeedInput>();
  const create = async (data: FeedInput) => {
    const id = await rss.createFeed(db, admin, data);
    values.set(id, data);
    return id;
  };
  const ready = async (id: string) => {
    await db.query(
      "UPDATE rss_host_limits SET next_allowed_at=now()-interval '1 second' WHERE host=(SELECT host FROM rss_feeds WHERE id=$1)",
      [id],
    );
    await db.query(
      "UPDATE rss_jobs SET available_at=now()-interval '1 second' WHERE feed_id=$1 AND state='pending'",
      [id],
    );
    await rss.enqueueFeed(db, admin, id);
  };
  const quiet = async (id: string) => {
    const feed = (await rss.feedDetail(db, admin, id)).feed;
    await rss.updateFeed(db, admin, id, feed.lock_version, { ...values.get(id)!, state: "paused" });
  };
  let main = "";
  await t.test("permissions, atomic CSV/OPML imports and no automatic activation", async () => {
    await assert.rejects(rss.createFeed(db, writer, input("forbidden")), { code: "FORBIDDEN" });
    await assert.rejects(rss.listFeeds(db, writer), { code: "FORBIDDEN" });
    const defaults = { categoryId: category, language: "es", country: "CO" };
    const csv =
      'url,medium,kind,language,country,category,license\nhttps://import.example.test/rss,"Fixture, publisher",specialist,es,CO,noticias,Pending';
    assert.equal(
      (await rss.importFeeds(db, admin, { format: "csv", text: csv, preview: true, defaults }))
        .created,
      0,
    );
    assert.equal((await rss.listFeeds(db, admin)).feeds.length, 0);
    assert.equal(
      (await rss.importFeeds(db, admin, { format: "csv", text: csv, preview: false, defaults }))
        .created,
      1,
    );
    assert.equal(
      (await rss.importFeeds(db, admin, { format: "csv", text: csv, preview: false, defaults }))
        .duplicates,
      1,
    );
    const imported = (await rss.listFeeds(db, admin)).feeds[0]!;
    assert.equal(imported.state, "pending");
    assert.equal(imported.authorized, false);
    assert.equal(imported.allow_summaries, false);
    await assert.rejects(rss.enqueueFeed(db, admin, imported.id), { code: "NOT_AUTHORIZED" });
    const opml =
      '<opml><body><outline><outline text="Fixture OPML" xmlUrl="https://opml.example.test/feed"/></outline></body></opml>';
    assert.equal(
      (await rss.importFeeds(db, admin, { format: "opml", text: opml, preview: false, defaults }))
        .created,
      1,
    );
    await assert.rejects(
      rss.importFeeds(db, admin, {
        format: "csv",
        text: "url,medium\nhttps://valid.example.test/rss,Valid\nhttp://invalid.example.test/rss,Invalid",
        preview: false,
        defaults,
      }),
      { code: "INVALID_IMPORT" },
    );
    assert.equal((await rss.listFeeds(db, admin)).feeds.length, 2);
  });
  await t.test(
    "scheduled jobs are idempotent, first read persists permitted metadata",
    async () => {
      main = await create(input("main"));
      assert.equal(await enqueueDue(db), 1);
      assert.equal(await enqueueDue(db), 0);
      assert.equal(await workOne(db, fixture.transport), true);
      const detail = await rss.feedDetail(db, admin, main);
      assert.equal(detail.items.length, 1);
      assert.equal(detail.runs[0]!.outcome, "read");
      assert.equal(detail.feed.etag, '"fixture-1"');
      assert.ok(detail.feed.last_read_at);
      assert.ok(detail.items[0]!.summary.length <= 24);
      assert.equal(detail.items[0]!.canonical_url, "https://publisher.example.com/a");
      assert.equal(
        (await db.query("SELECT count(*)::int AS total FROM cms_articles")).rows[0].total,
        0,
      );
    },
  );
  await t.test(
    "ETag/Last-Modified cause actual HTTPS 304 without duplicates; updates add only new entries",
    async () => {
      await ready(main);
      await workOne(db, fixture.transport);
      let detail = await rss.feedDetail(db, admin, main);
      assert.equal(detail.runs[0]!.outcome, "not_modified");
      assert.equal(detail.items.length, 1);
      assert.equal(fixture.requests.at(-1).etag, '"fixture-1"');
      assert.equal(fixture.requests.at(-1).modified, "Tue, 03 Nov 2026 12:00:00 GMT");
      await db.query(
        "UPDATE rss_feed_items SET normalization=NULL,normalized_at=NULL WHERE feed_id=$1",
        [main],
      );
      await db.query("UPDATE rss_feeds SET normalizer_version=NULL WHERE id=$1", [main]);
      await ready(main);
      await workOne(db, fixture.transport);
      assert.equal(fixture.requests.at(-1).etag, undefined);
      assert.equal(fixture.requests.at(-1).modified, undefined);
      assert.ok((await rss.feedDetail(db, admin, main)).items[0]!.normalization);
      fixture.state.version = 2;
      await ready(main);
      await workOne(db, fixture.transport);
      detail = await rss.feedDetail(db, admin, main);
      assert.equal(detail.items.length, 2);
      assert.equal(detail.runs[0]!.added, 1);
      assert.equal(detail.runs[0]!.updated, 1);
      const reopened = new pg.Pool({ connectionString: connection.href });
      try {
        assert.equal((await rss.feedDetail(reopened, admin, main)).items.length, 2);
      } finally {
        await reopened.end();
      }
    },
  );
  await t.test(
    "Atom and RSS share canonical identities while permissions govern summaries per feed",
    async () => {
      const atom = await create(input("atom", "/atom", { allowSummaries: false, summaryLimit: 0 }));
      await rss.enqueueFeed(db, admin, atom);
      await workOne(db, fixture.transport);
      const detail = await rss.feedDetail(db, admin, atom);
      assert.equal(detail.items.length, 1);
      assert.equal(detail.items[0]!.summary, "");
      assert.equal(
        (await db.query("SELECT count(*)::int AS total FROM rss_items")).rows[0].total,
        2,
      );
    },
  );
  await t.test(
    "per-host lease prevents concurrent requests and preserves pending jobs",
    async () => {
      const first = await create(input("shared", "/hold"));
      const second = await create(input("shared", "/rss"));
      await rss.enqueueFeed(db, admin, first);
      const running = workOne(db, fixture.transport);
      await fixture.waitForHold();
      await rss.enqueueFeed(db, admin, second);
      assert.equal(await workOne(db, fixture.transport), false);
      fixture.state.release();
      await running;
      await quiet(second);
    },
  );
  await t.test(
    "429 respects Retry-After and applies host-wide delay with visible error history",
    async () => {
      const id = await create(input("rate", "/429"));
      await ready(id);
      await workOne(db, fixture.transport);
      const detail = await rss.feedDetail(db, admin, id);
      assert.equal(detail.feed.last_error_code, "HTTP_429");
      assert.equal(detail.runs[0]!.http_status, 429);
      const seconds = (
        await db.query(
          "SELECT extract(epoch FROM next_allowed_at-now()) AS seconds FROM rss_host_limits WHERE host=$1",
          [detail.feed.host],
        )
      ).rows[0].seconds;
      assert.ok(Number(seconds) > 100);
      assert.equal(await workOne(db, fixture.transport), false);
      assert.ok(retryDelay(3, undefined, 0, 0) > retryDelay(1, undefined, 0, 0));
      await quiet(id);
    },
  );
  await t.test(
    "malformed XML, missing conditional validators and compressed oversized bodies never advance items",
    async () => {
      for (const [host, path, code] of [
        ["bad", "/bad", "INVALID_XML"],
        ["invalid304", "/empty304", "INVALID_304"],
        ["large", "/large", "BODY_TOO_LARGE"],
      ]) {
        const id = await create(input(host!, path!));
        await ready(id);
        await workOne(db, fixture.transport);
        const detail = await rss.feedDetail(db, admin, id);
        assert.equal(detail.feed.last_error_code, code);
        assert.equal(detail.items.length, 0);
        assert.equal(detail.feed.etag, null);
        await quiet(id);
      }
    },
  );
  await t.test("absolute timeout is enforced by the real HTTPS client", async () => {
    const id = await create(input("slow", "/slow"));
    await ready(id);
    const start = Date.now();
    await workOne(db, fixture.transport);
    const detail = await rss.feedDetail(db, admin, id);
    assert.equal(detail.feed.last_error_code, "TIMEOUT");
    assert.ok(Date.now() - start >= 9000);
    assert.ok(Date.now() - start < 15000);
    await quiet(id);
  });
  await t.test(
    "same-host redirects are separate paced jobs; cross-host redirects require review",
    async () => {
      const id = await create(input("redirect", "/redirect"));
      await ready(id);
      await workOne(db, fixture.transport);
      let detail = await rss.feedDetail(db, admin, id);
      assert.equal(detail.runs[0]!.outcome, "redirect");
      assert.equal(detail.feed.effective_url, "https://redirect.example.test/rss");
      await ready(id);
      await workOne(db, fixture.transport);
      detail = await rss.feedDetail(db, admin, id);
      assert.equal(detail.runs[0]!.outcome, "read");
      const cross = await create(input("cross", "/cross-host"));
      await ready(cross);
      await workOne(db, fixture.transport);
      assert.equal(
        (await rss.feedDetail(db, admin, cross)).feed.last_error_code,
        "REDIRECT_REVIEW",
      );
      await quiet(cross);
    },
  );
  await t.test(
    "revoking permissions during a request discards results and clears retained summaries",
    async () => {
      const current = (await rss.feedDetail(db, admin, main)).feed;
      await rss.updateFeed(db, admin, main, current.lock_version, {
        ...values.get(main)!,
        state: "pending",
        authorized: false,
        allowSummaries: false,
        summaryLimit: 0,
      });
      assert.ok((await rss.feedDetail(db, admin, main)).items.every((item) => item.summary === ""));
      fixture.state.release = null;
      const id = await create(input("revoked", "/hold"));
      await ready(id);
      const running = workOne(db, fixture.transport);
      await fixture.waitForHold();
      const feed = (await rss.feedDetail(db, admin, id)).feed;
      await rss.updateFeed(db, admin, id, feed.lock_version, {
        ...values.get(id)!,
        state: "disabled",
      });
      fixture.state.release();
      await running;
      const after = await rss.feedDetail(db, admin, id);
      assert.equal(after.items.length, 0);
      assert.equal(after.runs[0]!.outcome, "cancelled");
    },
  );
  await t.test("expired worker leases recover and network targets fail closed", async () => {
    const id = await create(input("expired"));
    await rss.enqueueFeed(db, admin, id);
    await db.query(
      "UPDATE rss_jobs SET state='running',attempts=1,lease_token=gen_random_uuid(),lease_expires_at=now()-interval '1 minute' WHERE feed_id=$1 AND state='pending'",
      [id],
    );
    assert.equal(await recoverExpired(db), 1);
    assert.equal((await rss.feedDetail(db, admin, id)).feed.last_error_code, "LEASE_EXPIRED");
    await quiet(id);
    await assert.rejects(new SafeHttpsTransport([]).get("https://feeds.example.test/rss", {}), {
      code: "NOT_ALLOWED",
    });
    for (const [ip, family] of [
      ["127.0.0.1", 4],
      ["169.254.169.254", 4],
      ["10.0.0.1", 4],
      ["::1", 6],
      ["::ffff:127.0.0.1", 6],
    ])
      assert.equal(isPublicAddress(String(ip), Number(family)), false);
    assert.equal(isPublicAddress("1.1.1.1", 4), true);
  });
  await t.test(
    "normalized facts persist with per-source provenance and rights revocation removes all summary copies",
    async () => {
      const id = await create(input("normalize", "/normalization"));
      await rss.enqueueFeed(db, admin, id);
      await workOne(db, fixture.transport);
      let detail = await rss.feedDetail(db, admin, id);
      assert.equal(detail.items.length, 2);
      const entry = detail.items.find((i) => i.title.startsWith("Toyota"))!;
      assert.ok(entry.normalized_at);
      assert.equal(entry.normalization!.language, "es-CO");
      assert.deepEqual(entry.normalization!.authors, ["Ana Fixture"]);
      assert.equal(entry.normalization!.sourceDate.utc, "2026-11-03T12:00:00.000Z");
      assert.equal(entry.normalization!.sourceDate.offsetMinutes, -300);
      for (const fact of entry.normalization!.facts) {
        assert.equal(fact.source.feedId, id);
        assert.equal(fact.source.feedUrl, "https://normalize.example.test/normalization");
        assert.equal(fact.source.itemUrl, "https://publisher.example.com/normalized");
        assert.ok(Number.isFinite(Date.parse(fact.source.observedAt)));
      }
      assert.ok(
        detail.items
          .find((i) => i.title.startsWith("Incomplete"))!
          .normalization!.warnings.includes("date_invalid"),
      );
      await rss.updateFeed(db, admin, id, detail.feed.lock_version, {
        ...values.get(id)!,
        summaryLimit: 8,
      });
      detail = await rss.feedDetail(db, admin, id);
      assert.ok(
        detail.items.every(
          (i) =>
            i.summary.length <= 8 &&
            i
              .normalization!.facts.filter((f) => f.field === "summary")
              .every((f) => f.value.length <= 8),
        ),
      );
      await rss.updateFeed(db, admin, id, detail.feed.lock_version, {
        ...values.get(id)!,
        authorized: false,
        allowSummaries: false,
        state: "disabled",
      });
      detail = await rss.feedDetail(db, admin, id);
      assert.ok(
        detail.items.every(
          (i) => !i.summary && !i.normalization!.facts.some((f) => f.field === "summary"),
        ),
      );
      assert.ok(detail.items.every((i) => i.normalization!.facts.some((f) => f.field === "title")));
    },
  );
  await t.test("HTTP panel endpoints use real sessions and reject writers", async () => {
    process.env["CMS_DATABASE_URL"] = connection.href;
    process.env["APP_ENV"] = "development";
    const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
    const request = async (path: string, options: RequestInit = {}) =>
      (await handleCmsRequest(new Request(`http://localhost/api/cms${path}`, options)))!;
    const signIn = await request("/login", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ email: "writer@example.test", password }),
    });
    const cookie = signIn.headers.get("set-cookie")!.split(";")[0]!;
    assert.equal((await request("/rss", { headers: { Cookie: cookie } })).status, 403);
    assert.equal((await request("/rss")).status, 401);
    const { getCmsPool } = await import("../src/features/cms/database.server.ts");
    await getCmsPool().end();
  });
});
