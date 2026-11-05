import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import * as community from "../src/features/community/service.server.ts";
import { advise, resolveFavorites } from "../src/features/community/advisor.server.ts";
import { handleCommunityRequest } from "../src/features/community/http.server.ts";
import { toolsFixture } from "./helpers/tools-fixture.mjs";
import { saveVehicleSource, vehicleBoard } from "../src/features/vehicles/service.server.ts";
const url = process.env.CMS_TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `community_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
await test("community retrieval, consent, permissions and limits use real PostgreSQL", async (t) => {
  await control.query(`CREATE SCHEMA ${schema}`);
  t.after(async () => {
    await db.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  for (const f of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(readFileSync(new URL(`../database/migrations/${f}`, import.meta.url), "utf8"));
  await bootstrap(db, "admin@example.test", "Fixture community admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor,
    s = await community.visitor(db, undefined, true);
  await t.test("empty evidence abstains and creates no content or fake AI cost", async () => {
    const r = await advise(db, s.hash, { question: "electrificación" });
    assert.equal(r.status, "abstained");
    assert.equal(r.modelCostMinor, 0);
    assert.deepEqual(r.citations, []);
    assert.equal((await community.listPolls(db)).length, 0);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
  });
  const fx = await toolsFixture(db, admin, writer);
  await t.test(
    "answers quote only published internal articles and vehicle snapshots with citations",
    async () => {
      const a = await advise(db, s.hash, { question: "magnetismo" });
      assert.equal(a.status, "answered");
      assert.ok(a.citations.some((c) => c.id === fx.article && c.url.startsWith("/articulos/")));
      for (const c of a.citations) assert.ok(c.revisionId && c.publishedAt && c.extract);
      const v = await advise(db, s.hash, { question: "Modelo" });
      assert.ok(v.citations.some((c) => c.kind === "vehicle"));
      assert.ok(!JSON.stringify(v).includes("permissionNotes"));
    },
  );
  await t.test(
    "private drafts and unsupported purchasing requests never manufacture an answer",
    async () => {
      const a = await advise(db, s.hash, { question: "PRIVATE_SEARCH_CANARY" });
      assert.equal(a.status, "abstained");
      const b = await advise(db, s.hash, { question: "¿Cuál es el mejor auto?" });
      assert.equal(b.status, "abstained");
      assert.equal(b.retrievals, 0);
    },
  );
  await t.test(
    "favorite resolution excludes private or withdrawn records and never stores choices",
    async () => {
      const r = await resolveFavorites(db, [
        { kind: "article", id: fx.article },
        { kind: "article", id: fx.draft },
        { kind: "vehicle", id: fx.vf.variant.id },
      ]);
      assert.equal(r.items.length, 2);
      assert.equal(r.unavailable, 1);
      assert.ok(r.items.every((i) => i.title && i.url));
    },
  );
  const pollDoc = {
    question: "Preferencia original de prueba aislada",
    choices: ["Opción uno", "Opción dos"],
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 86400000).toISOString(),
  };
  let pollId: string;
  await t.test(
    "only actual reviewers administer immutable poll definitions with audit",
    async () => {
      await assert.rejects(() => community.createPoll(db, writer, pollDoc), { status: 403 });
      pollId = (await community.createPoll(db, admin, pollDoc)).id;
      assert.equal((await community.listPolls(db)).length, 0);
      await community.setPollState(db, admin, pollId, {
        state: "active",
        reason: "Activación humana de fixture aislada",
      });
      assert.equal((await community.listPolls(db)).length, 1);
      await assert.rejects(() =>
        db.query("UPDATE community_polls SET question='Changed definition' WHERE id=$1", [pollId]),
      );
      assert.ok(
        (await db.query("SELECT 1 FROM cms_audit WHERE action='community_poll_active'")).rowCount,
      );
    },
  );
  await t.test(
    "concurrent repeated votes record exactly once and do not change an existing choice",
    async () => {
      const r = await Promise.all(
        Array.from({ length: 5 }, () => community.vote(db, s.hash, { pollId, choice: 0 })),
      );
      assert.equal(r.filter((r) => r.state === "recorded").length, 1);
      const again = await community.vote(db, s.hash, { pollId, choice: 1 });
      assert.equal(again.state, "already_recorded");
      assert.deepEqual(
        again.counts.map((c) => c.count),
        [1, 0],
      );
      await assert.rejects(() => community.vote(db, s.hash, { pollId, choice: 5 }), {
        status: 400,
      });
    },
  );
  const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
    handleCommunityRequest(
      new Request(`http://localhost/api/community${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost", ...headers },
        body: JSON.stringify(data),
      }),
      db,
    ) as Promise<Response>;
  await t.test(
    "HTTP requires explicit session consent, origin and CSRF and omits credentials",
    async () => {
      assert.equal(
        (await post("/session", { consent: true }, { origin: "https://attacker.example.test" }))
          .status,
        403,
      );
      assert.equal((await post("/session", { consent: false })).status, 400);
      const r = await post("/session", { consent: true }),
        cookie = r.headers.get("set-cookie")!.split(";")[0]!,
        { csrf } = await r.json();
      assert.match(r.headers.get("set-cookie")!, /HttpOnly; SameSite=Strict/);
      assert.equal((await post("/advisor", { question: "Modelo" }, { cookie })).status, 403);
      const answered = await post(
        "/advisor",
        { question: "Modelo" },
        { cookie, "x-community-csrf": csrf },
      );
      assert.equal(answered.status, 200);
      assert.equal(answered.headers.get("cache-control"), "no-store, private");
      await post("/vote", { pollId, choice: 1 }, { cookie, "x-community-csrf": csrf });
      assert.equal((await post("/forget", {}, { cookie, "x-community-csrf": csrf })).status, 200);
      assert.equal(
        (await post("/advisor", { question: "Modelo" }, { cookie, "x-community-csrf": csrf }))
          .status,
        401,
      );
      assert.equal(
        (
          await db.query("SELECT count(*)::int AS n FROM community_votes WHERE poll_id=$1", [
            pollId,
          ])
        ).rows[0].n,
        1,
      );
      assert.equal(
        (await post("/session", { consent: true, padding: "x".repeat(5000) })).status,
        413,
      );
    },
  );
  await t.test(
    "newsletter remains unavailable without collecting or claiming an email was sent",
    async () => {
      await assert.rejects(
        () =>
          community.subscribeNewsletter({
            email: "fixture@example.test",
            consent: true,
            consentVersion: "newsletter-v1",
          }),
        { status: 503, code: "NEWSLETTER_NOT_CONFIGURED" },
      );
      assert.equal(
        (
          await post("/newsletter", {
            email: "fixture@example.test",
            consent: true,
            consentVersion: "newsletter-v1",
          })
        ).status,
        503,
      );
      const tables = (
        await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema=$1", [
          schema,
        ])
      ).rows;
      assert.ok(!tables.some((r) => /newsletter|subscriber/.test(r.table_name)));
    },
  );
  await t.test(
    "registered embeds reject arbitrary or tracking URLs and rankings need methodology",
    async () => {
      const media = {
        url: "https://www.youtube-nocookie.com/embed/abcdefghijk",
        alt: "Fixture embedded original",
        license: "Original fixture authorized",
        attribution: "Fixture original team",
        mimeType: "video/youtube",
        captionsUrl: "https://media.example.test/fixture.vtt",
      };
      await cms.addReference(db, admin, "media", media);
      await assert.rejects(
        () => cms.addReference(db, admin, "media", { ...media, url: media.url + "?autoplay=1" }),
        { status: 400 },
      );
      const id = await fx.sf.create("ranking-method-required", {
        format: "ranking",
        blocks: [
          {
            type: "ranking",
            items: [{ title: "Entrada original de fixture", text: "Motivo de orden original" }],
          },
        ],
      });
      let d = await cms.articleDetail(db, admin, id);
      await cms.transition(db, admin, id, d.lock_version, "requires_verification");
      d = await cms.articleDetail(db, admin, id);
      await assert.rejects(() => cms.transition(db, admin, id, d.lock_version, "approved"), {
        status: 400,
        code: "VERIFICATION_REQUIRED",
      });
    },
  );
  await t.test("closed polls reject votes and cannot be silently reopened", async () => {
    await community.setPollState(db, admin, pollId, {
      state: "closed",
      reason: "Cerrar prueba de participación aislada",
    });
    await assert.rejects(() => community.vote(db, s.hash, { pollId, choice: 0 }), { status: 409 });
    await assert.rejects(
      () =>
        community.setPollState(db, admin, pollId, {
          state: "active",
          reason: "Intento de reactivación no autorizado",
        }),
      { status: 409 },
    );
  });
  await t.test("source revocation immediately removes advisor and favorite evidence", async () => {
    await cms.verifySource(db, admin, fx.sf.source.id, false);
    const src = (await vehicleBoard(db, admin)).sources.find((v) => v.id === fx.vf.source.id)!;
    await saveVehicleSource(db, admin, {
      id: src.id,
      version: src.lock_version,
      data: { ...fx.vf.sourceData, authorized: false },
      reason: "Retirar derechos del fixture de comunidad",
    });
    const other = await community.visitor(db, undefined, true);
    assert.equal((await advise(db, other.hash, { question: "Modelo" })).status, "abstained");
    assert.equal(
      (
        await resolveFavorites(db, [
          { kind: "article", id: fx.article },
          { kind: "vehicle", id: fx.vf.variant.id },
        ])
      ).items.length,
      0,
    );
  });
  await t.test("self-erasure works for an expired session even while globally paused", async () => {
    const expired = await community.visitor(db, undefined, true);
    await db.query(
      "UPDATE community_sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",
      [expired.hash],
    );
    await db.query("UPDATE community_control SET paused=true WHERE singleton");
    const cookie = `zona_community=${expired.token}`;
    assert.equal(
      (await post("/forget", {}, { cookie, origin: "https://attacker.example.test" })).status,
      403,
    );
    assert.equal((await post("/forget", {}, { cookie })).status, 200);
    assert.equal(
      (await db.query("SELECT 1 FROM community_sessions WHERE token_hash=$1", [expired.hash]))
        .rowCount,
      0,
    );
    await db.query("UPDATE community_control SET paused=false WHERE singleton");
  });
  await t.test(
    "rate limits commit denied attempts and global pause overrides anonymous sessions",
    async () => {
      await assert.rejects(
        () =>
          community.configureCommunity(db, writer, {
            version: 1,
            paused: false,
            dailyLimit: 1000,
            advisorPerMinute: 1,
            reason: "Intento desde rol no administrador",
          }),
        { status: 403 },
      );
      await community.configureCommunity(db, admin, {
        version: 1,
        paused: false,
        dailyLimit: 1000,
        advisorPerMinute: 1,
        reason: "Configurar límite de prueba aislada",
      });
      const other = await community.visitor(db, undefined, true);
      await advise(db, other.hash, { question: "modelo" });
      await assert.rejects(() => advise(db, other.hash, { question: "modelo" }), { status: 429 });
      assert.equal(
        (
          await db.query("SELECT used FROM community_rate WHERE scope=$1", [
            `advisor:${other.hash}`,
          ])
        ).rows[0].used,
        2,
      );
      await db.query("UPDATE editorial_ops_control SET paused=true WHERE singleton");
      await assert.rejects(() => community.consume(db, other.hash, "advisor"), {
        status: 503,
        code: "PAUSED",
      });
      await db.query("UPDATE editorial_ops_control SET paused=false WHERE singleton");
      await community.configureCommunity(db, admin, {
        version: 2,
        paused: false,
        dailyLimit: 10,
        advisorPerMinute: 1,
        reason: "Verificar techo global compartido de pruebas",
      });
      await assert.rejects(() => community.visitor(db, undefined, true), { status: 429 });
    },
  );
  await t.test(
    "cleanup expires sessions with their votes and old counters without logging identities",
    async () => {
      await db.query(
        "UPDATE community_sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",
        [s.hash],
      );
      await db.query(
        "INSERT INTO community_rate(scope,bucket,used) VALUES('old',now()-interval '8 days',1)",
      );
      const c = await community.cleanupCommunity(db);
      assert.ok(c.expiredSessions >= 1 && c.expiredCounters >= 1);
      assert.equal(
        (await db.query("SELECT 1 FROM community_votes WHERE session_hash=$1", [s.hash])).rowCount,
        0,
      );
    },
  );
});
