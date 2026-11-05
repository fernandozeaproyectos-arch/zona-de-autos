import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import * as ops from "../src/features/operations/service.server.ts";
import {
  reserveAiBudget,
  recordAiReceipt,
  releaseAiBudget,
} from "../src/features/operations/budget.server.ts";
import { operationsTick } from "../src/features/operations/runner.server.ts";
import { enqueueDue, workOne } from "../src/features/rss/worker.server.ts";
import { createFeed } from "../src/features/rss/registry.server.ts";
import { approveQualityFixture } from "./helpers/quality-fixture.mjs";
import type { Settings } from "../src/features/operations/policy.ts";
import { rssTlsFixture } from "./helpers/rss-tls.mjs";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `ops_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
await test("Operational controls, real persistence, no production side effects", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture ops admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "editor@example.test",
    name: "Fixture editor",
    password,
    role: "editor",
  });
  const editor = (await login(db, "editor@example.test", password)).actor;
  const refs = await cms.references(db, admin),
    author = refs.authors.find((a) => a.user_id === writer.id)!,
    category = refs.terms.find((a) => a.kind === "category")!;
  await cms.addReference(db, admin, "source", {
    title: "Authorized isolated fixture",
    url: "https://example.test/source",
    license: "Test only",
    verified: true,
  });
  const source = (await cms.references(db, admin)).sources[0]!;
  const configure = async (patch: Partial<Settings> = {}, paused = false) => {
    const d = await ops.operationsDashboard(db, admin);
    await ops.updateOperations(db, admin, {
      version: d.context.version,
      paused,
      settings: { ...d.context.settings, ...patch },
      reason: "Prueba explícita en esquema aislado",
    });
  };
  const make = async (n: number) =>
    cms.createArticle(db, writer, {
      title: `Documento operativo de prueba ${n}`,
      slug: `operativo-${n}`,
      excerpt: "Resumen para pruebas aisladas de operación.",
      authorId: author.id,
      categoryId: category.id,
      tagIds: [],
      sourceIds: [source.id],
      blocks: [{ type: "paragraph", text: `Contenido aislado ${n}. Sin afirmaciones externas.` }],
    });
  const approve = async (id: string) => {
    await cms.transition(
      db,
      writer,
      id,
      (await cms.articleDetail(db, writer, id)).lock_version,
      "requires_verification",
    );
    await approveQualityFixture(db, admin, id);
    await cms.transition(
      db,
      admin,
      id,
      (await cms.articleDetail(db, admin, id)).lock_version,
      "approved",
    );
  };
  const schedule = async (id: string) =>
    cms.transition(
      db,
      admin,
      id,
      (await cms.articleDetail(db, admin, id)).lock_version,
      "scheduled",
      new Date(Date.now() + 3600000).toISOString(),
    );
  const due = async () => {
    await db.query(
      "UPDATE cms_articles SET scheduled_at=now()-interval '1 minute' WHERE state='scheduled'",
    );
  };
  const publish = async (id: string) =>
    cms.transition(
      db,
      admin,
      id,
      (await cms.articleDetail(db, admin, id)).lock_version,
      "published",
    );
  await t.test(
    "additive migration observes existing public snapshots without inventing publisher identity",
    async () => {
      const legacySchema = `${schema}_legacy`,
        legacyUrl = new URL(connection.href);
      legacyUrl.searchParams.set("options", `-c search_path=${legacySchema}`);
      const legacy = new pg.Pool({ connectionString: legacyUrl.href });
      await control.query(`CREATE SCHEMA ${legacySchema}`);
      try {
        for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
          .filter((f) => f.endsWith(".sql") && !f.startsWith("0011_"))
          .sort())
          await legacy.query(
            readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
          );
        await bootstrap(legacy, "legacy@example.test", "Legacy fixture", password);
        const actor = (await login(legacy, "legacy@example.test", password)).actor;
        const refs = await cms.references(legacy, actor);
        const id = await cms.createArticle(legacy, actor, {
          title: "Snapshot previo aislado",
          slug: "legacy-fixture",
          excerpt: "Solo prueba de migración",
          authorId: refs.authors[0]!.id,
          categoryId: refs.terms.find((t) => t.kind === "category")!.id,
          tagIds: [],
          sourceIds: [],
          blocks: [],
        });
        await legacy.query(
          "UPDATE cms_articles SET state='published',published_revision_id=current_revision_id,approved_revision_id=current_revision_id,published_at=now() WHERE id=$1",
          [id],
        );
        await legacy.query(
          readFileSync(
            new URL("../database/migrations/0011_operations.sql", import.meta.url),
            "utf8",
          ),
        );
        const observed = (
          await legacy.query("SELECT * FROM editorial_publications WHERE article_id=$1", [id])
        ).rows[0];
        assert.equal(observed.origin, "observed_legacy");
        assert.equal(observed.actor_id, null);
        assert.equal((await cms.articleDetail(legacy, actor, id)).state, "published");
      } finally {
        await legacy.end();
        await control.query(`DROP SCHEMA ${legacySchema} CASCADE`);
      }
    },
  );
  await t.test("no content is manufactured by an empty operational cycle", async () => {
    const result = await operationsTick(db, fixture.transport);
    assert.equal(result.published, 0);
    assert.equal(result.processed, 0);
    assert.equal((await cms.listArticles(db, admin)).length, 0);
    const d = await ops.operationsDashboard(db, admin);
    assert.equal(d.metrics.ai_latency_ms, null);
    assert.equal(d.metrics.totalCostPerNote, null);
    assert.equal(d.workers[0].state, "completed");
  });
  await t.test("server roles, optimistic configuration and calendar input validation", async () => {
    const d = await ops.operationsDashboard(db, admin),
      input = {
        version: d.context.version,
        paused: true,
        settings: d.context.settings,
        reason: "Prueba de permisos del motor",
      };
    await assert.rejects(
      ops.updateOperations(db, { ...writer, role: "superadministrador" }, input),
      { code: "FORBIDDEN" },
    );
    await assert.rejects(ops.updateOperations(db, editor, input), { code: "FORBIDDEN" });
    await assert.rejects(ops.operationsDashboard(db, writer), { code: "FORBIDDEN" });
    await ops.updateOperations(db, admin, input);
    await assert.rejects(ops.updateOperations(db, admin, input), { code: "CONFLICT" });
    await assert.rejects(ops.operationsDashboard(db, admin, "2026-02-30"));
    await configure();
  });
  let first = "";
  await t.test(
    "pause preserves scheduled jobs and prevents manual and automatic publication",
    async () => {
      first = await make(1);
      await approve(first);
      await schedule(first);
      await due();
      await configure({}, true);
      assert.equal(await cms.runDuePublications(db), 0);
      assert.equal((await cms.articleDetail(db, admin, first)).state, "scheduled");
      assert.equal(
        Number(
          (await db.query("SELECT sum(attempts) AS n FROM editorial_publication_jobs")).rows[0].n,
        ),
        0,
      );
      const paused = await operationsTick(db, fixture.transport);
      assert.equal(paused.state, "paused");
      await cms.transition(
        db,
        admin,
        first,
        (await cms.articleDetail(db, admin, first)).lock_version,
        "approved",
      );
      await assert.rejects(publish(first), { code: "GLOBAL_PAUSE" });
      await schedule(first);
      await due();
      await configure();
      assert.equal(await cms.runDuePublications(db), 1);
      assert.equal(await cms.runDuePublications(db), 0);
      assert.equal(
        (await db.query("SELECT count(*)::int AS n FROM editorial_publications")).rows[0].n,
        1,
      );
    },
  );
  await t.test("real RSS requests wait during pause and resume without losing work", async () => {
    const feed = await createFeed(db, admin, {
      url: "https://ops.example.test/rss",
      medium: "Fixture TLS",
      kind: "other",
      language: "es",
      country: "MX",
      categoryId: category.id,
      license: "Isolated fixture only",
      authorizationNote: "Fixture authorization for local tests",
      authorized: true,
      allowSummaries: false,
      summaryLimit: 0,
      trust: 50,
      state: "active",
      frequencyMinutes: 30,
      priority: 50,
    });
    await enqueueDue(db);
    await configure({}, true);
    assert.equal(await workOne(db, fixture.transport), false);
    assert.equal(
      (await db.query("SELECT attempts FROM rss_jobs WHERE feed_id=$1", [feed])).rows[0].attempts,
      0,
    );
    await configure();
    assert.equal(await workOne(db, fixture.transport), true);
    assert.equal(
      (await db.query("SELECT count(*)::int AS n FROM editorial_rss_dispatches")).rows[0].n,
      1,
    );
    assert.equal((await ops.operationsDashboard(db, admin)).metrics.rss_latency_ms !== null, true);
  });
  await t.test(
    "calendar rescheduling retains history and cancels only obsolete intent",
    async () => {
      const id = await make(2);
      await approve(id);
      await schedule(id);
      const a = await cms.articleDetail(db, admin, id);
      const at = new Date(Date.now() + 7200000).toISOString();
      await ops.reschedule(db, admin, id, {
        version: a.lock_version,
        scheduledAt: at,
        reason: "Mover horario de fixture aislada",
      });
      const jobs = (
        await db.query("SELECT state FROM editorial_publication_jobs WHERE article_id=$1", [id])
      ).rows;
      assert.deepEqual(jobs.map((j) => j.state).sort(), ["cancelled", "pending"]);
      const calendar = await ops.operationsDashboard(db, admin);
      assert.equal(
        calendar.calendar.some((a) => a.id === id),
        true,
      );
      await cms.transition(
        db,
        admin,
        id,
        (await cms.articleDetail(db, admin, id)).lock_version,
        "draft",
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM editorial_publication_jobs WHERE article_id=$1 AND state='pending'",
            [id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await t.test(
    "40/day pilot ceiling is atomic across concurrent manual and scheduled publication",
    async () => {
      const ids = [] as string[];
      for (let n = 10; n < 51; n++) ids.push(await make(n));
      for (const id of ids) await approve(id);
      for (const id of ids.slice(0, 20)) await schedule(id);
      await due();
      await configure({ dailyPublicationLimit: 40, publicationBatchSize: 20 });
      const results = await Promise.allSettled([
        cms.runDuePublications(db),
        cms.runDuePublications(db),
        ...ids.slice(20).map(publish),
      ]);
      assert.equal(
        results
          .filter((r) => r.status === "rejected")
          .every((r) => r.status === "rejected" && r.reason.code === "DAILY_PUBLICATION_LIMIT"),
        true,
        JSON.stringify(
          results
            .filter((r) => r.status === "rejected")
            .map((r) =>
              r.status === "rejected" ? { code: r.reason.code, message: r.reason.message } : null,
            ),
        ),
      );
      assert.equal(
        (await db.query("SELECT count(*)::int AS n FROM editorial_publications")).rows[0].n,
        40,
      );
      assert.equal(
        (await db.query("SELECT count(DISTINCT revision_id)::int AS n FROM editorial_publications"))
          .rows[0].n,
        40,
      );
      await ops.refreshOperationsAlerts(db, admin);
      assert.equal(
        (await ops.operationsDashboard(db, admin)).alerts.some(
          (a) => a.alert_key === "publication-limit",
        ),
        true,
      );
      await configure({ dailyPublicationLimit: 50 });
      await cms.runDuePublications(db);
    },
  );
  await t.test(
    "quality failure remains blocked, traced and cannot be retried as infrastructure failure",
    async () => {
      const id = await make(60);
      await approve(id);
      await schedule(id);
      await due();
      await db.query("UPDATE cms_sources SET verified=false WHERE id=$1", [source.id]);
      await cms.runDuePublications(db);
      const a = await cms.articleDetail(db, admin, id);
      assert.equal(a.state, "requires_verification");
      const j = (
        await db.query(
          "SELECT * FROM editorial_publication_jobs WHERE article_id=$1 AND state='failed'",
          [id],
        )
      ).rows[0];
      assert.ok(j);
      await assert.rejects(
        ops.retryPublication(db, admin, j.id, { reason: "No eludir revisión de calidad" }),
        { code: "NOT_RETRYABLE" },
      );
      await db.query("UPDATE cms_sources SET verified=true WHERE id=$1", [source.id]);
    },
  );
  await t.test(
    "transient publication error retries with backoff and unique append-only attempts",
    async () => {
      const id = await make(61);
      await approve(id);
      await schedule(id);
      await due();
      await db.query(
        `CREATE FUNCTION ops_test_transient() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.state='published' AND NEW.id='${id}'::uuid THEN RAISE EXCEPTION 'fixture transient' USING ERRCODE='57014'; END IF; RETURN NEW; END $$;CREATE TRIGGER ops_fixture_transient BEFORE UPDATE ON cms_articles FOR EACH ROW EXECUTE FUNCTION ops_test_transient()`,
      );
      assert.equal(await cms.runDuePublications(db), 0);
      const job = (
        await db.query(
          "SELECT * FROM editorial_publication_jobs WHERE article_id=$1 AND state='pending'",
          [id],
        )
      ).rows[0];
      assert.equal(job.last_error, "57014");
      assert.ok(new Date(job.available_at).getTime() > Date.now());
      for (let n = 0; n < 2; n++) {
        await db.query("UPDATE editorial_publication_jobs SET available_at=now() WHERE id=$1", [
          job.id,
        ]);
        assert.equal(await cms.runDuePublications(db), 0);
      }
      assert.equal(
        (await db.query("SELECT state FROM editorial_publication_jobs WHERE id=$1", [job.id]))
          .rows[0].state,
        "failed",
      );
      await ops.retryPublication(db, admin, job.id, {
        reason: "Fallo transitorio revisado en fixture aislada",
      });
      await db.query(
        "DROP TRIGGER ops_fixture_transient ON cms_articles;DROP FUNCTION ops_test_transient()",
      );
      await db.query("UPDATE editorial_publication_jobs SET available_at=now() WHERE id=$1", [
        job.id,
      ]);
      assert.equal(await cms.runDuePublications(db), 1);
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM editorial_publication_attempts WHERE job_id=$1",
            [job.id],
          )
        ).rows[0].n,
        4,
      );
    },
  );
  await t.test(
    "budget reservations serialize, receipts are idempotent and overrun is visible",
    async () => {
      await configure({ dailyBudgetMicros: 100000 });
      const holds = await Promise.allSettled([
        reserveAiBudget(db, { requestKey: "a", articleId: null, estimatedMicros: 60000 }),
        reserveAiBudget(db, { requestKey: "b", articleId: null, estimatedMicros: 60000 }),
      ]);
      assert.equal(holds.filter((r) => r.status === "fulfilled").length, 1);
      const hold = holds.find((r) => r.status === "fulfilled")!;
      assert.equal(hold.status, "fulfilled");
      if (hold.status !== "fulfilled") throw new Error("Missing reservation");
      const receipt = {
        reservationId: hold.value.id,
        receiptKey: "trusted-fixture-receipt",
        provider: "isolated-test",
        model: "fixture-only",
        inputTokens: 100,
        outputTokens: 20,
        costMicros: 120000,
        latencyMs: 150,
        occurredAt: new Date().toISOString(),
      };
      const id = await recordAiReceipt(db, receipt);
      assert.equal(await recordAiReceipt(db, receipt), id);
      await assert.rejects(recordAiReceipt(db, { ...receipt, costMicros: 1 }), {
        code: "IDEMPOTENCY_CONFLICT",
      });
      await assert.rejects(
        reserveAiBudget(db, { requestKey: "c", articleId: null, estimatedMicros: 1 }),
        { code: "BUDGET_BLOCKED" },
      );
      await ops.refreshOperationsAlerts(db, admin);
      const d = await ops.operationsDashboard(db, admin);
      assert.equal(d.metrics.ai_cost_today_micros, 120000);
      assert.equal(d.metrics.ai_tokens, 120);
      assert.equal(d.metrics.ai_latency_ms, 150);
      const alert = d.alerts.find((a) => a.alert_key === "budget")!;
      assert.ok(alert);
      await ops.acknowledgeAlert(db, admin, alert.id, {
        version: alert.lock_version,
        reason: "Consumo del recibo aislado revisado",
      });
      await ops.refreshOperationsAlerts(db, admin);
      assert.equal(
        (await ops.operationsDashboard(db, admin)).alerts.find((a) => a.id === alert.id)!.state,
        "acknowledged",
      );
      await assert.rejects(db.query("DELETE FROM editorial_ai_usage"), /immutable|inmutable/i);
      await configure({ dailyBudgetMicros: 200000 });
      const r = await reserveAiBudget(db, {
        requestKey: "released",
        articleId: null,
        estimatedMicros: 100,
      });
      await releaseAiBudget(db, r.id);
      assert.equal(
        (await db.query("SELECT state FROM editorial_budget_reservations WHERE id=$1", [r.id]))
          .rows[0].state,
        "released",
      );
    },
  );
  await t.test("overlapping cron cycles do not duplicate work", async () => {
    const lock = await db.connect();
    try {
      await lock.query("SELECT pg_advisory_lock(731903835)");
      assert.equal((await operationsTick(db, fixture.transport)).state, "busy");
    } finally {
      await lock.query("SELECT pg_advisory_unlock(731903835)");
      lock.release();
    }
  });
  await t.test("HTTP authentication and CSRF protect controls, GET is read only", async () => {
    process.env["APP_ENV"] = "development";
    process.env["CMS_DATABASE_URL"] = connection.href;
    const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
    const { getCmsPool } = await import("../src/features/cms/database.server.ts");
    t.after(() => getCmsPool().end());
    const session = await login(db, "admin@example.test", password);
    const cookie = `zona_cms_session=${session.token}`;
    assert.equal(
      (await handleCmsRequest(new Request("http://localhost/api/cms/operations")))!.status,
      401,
    );
    assert.equal(
      (await handleCmsRequest(
        new Request("http://localhost/api/cms/operations/refresh", {
          method: "POST",
          headers: { cookie, "content-type": "application/json", origin: "https://other.test" },
          body: "{}",
        }),
      ))!.status,
      403,
    );
    const before = (await db.query("SELECT count(*)::int AS n FROM editorial_ops_alert_events"))
      .rows[0].n;
    assert.equal(
      (await handleCmsRequest(
        new Request("http://localhost/api/cms/operations", { headers: { cookie } }),
      ))!.status,
      200,
    );
    assert.equal(
      (await db.query("SELECT count(*)::int AS n FROM editorial_ops_alert_events")).rows[0].n,
      before,
    );
  });
});
