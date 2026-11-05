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
import * as facts from "../src/features/facts/service.server.ts";
import type { FeedInput } from "../src/features/rss/model.ts";
import type { ClaimInput, SourceInput } from "../src/features/facts/model.ts";
import { rssTlsFixture } from "./helpers/rss-tls.mjs";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `facts_test_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex");
await test("factual cards enforce evidence, independence, contradictions and abstention with PostgreSQL", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture verifier", password);
  const actor = (await login(db, "admin@example.test", password)).actor;
  await createUser(db, actor, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  const category = (await db.query("SELECT id FROM cms_terms WHERE slug='noticias'")).rows[0].id;
  const input = (host: string): FeedInput => ({
    url: `https://${host}.example.test/events`,
    medium: host,
    kind: "other",
    language: "es",
    country: "MX",
    categoryId: category,
    license: "Fixture rights",
    authorizationNote: "Local fixture only",
    authorized: true,
    allowSummaries: false,
    summaryLimit: 0,
    trust: 80,
    state: "active",
    frequencyMinutes: 30,
    priority: 50,
  });
  const feeds = [];
  for (const host of ["facts-a", "facts-b"]) {
    const id = await rss.createFeed(db, actor, input(host));
    feeds.push(id);
    await rss.enqueueFeed(db, actor, id);
    await workOne(db, fixture.transport);
  }
  await events.analyzeEvents(db, actor);
  const board = await events.eventBoard(db, actor),
    launch = board.events.find((e) => e.members.length === 2)!.id,
    safety = board.events.find((e) => e.members.length === 1)!.id;
  const get = async (eventId = launch) => (await facts.getFactCard(db, actor, eventId))!;
  const sourceInput = (name: string, patch: Partial<SourceInput> = {}): SourceInput => ({
    medium: name,
    url: `https://docs.example.test/${name}`,
    documentType: "specification",
    rssField: "title",
    publishedAt: new Date().toISOString(),
    excerpt: "Potencia 140 kW. Vocero fixture: Declaración literal de fixture.",
    authorized: true,
    permissionsNote: "Fixture permission, not an external real source",
    termsUrl: "https://docs.example.test/terms",
    permissionExpiresAt: new Date(Date.now() + 86400000).toISOString(),
    checkedAt: new Date(Date.now() - 60000).toISOString(),
    organizationGroup: name,
    independenceConfirmed: true,
    independenceNote: "Independent local fixture organization",
    officialConfirmed: true,
    officialNote: "Official ownership attested only in fixture",
    allowQuotes: true,
    quoteLimit: 100,
    ...patch,
  });
  const claim = (ids: string[], patch: Partial<ClaimInput> = {}): ClaimInput => ({
    kind: "fact",
    subject: "Toyota Corolla",
    predicate: "lanzamiento",
    scope: "MX 2026",
    value: "anunciado",
    unit: "",
    statement: "Lanzamiento anunciado para México",
    important: true,
    citations: ids.map((sourceId) => ({ sourceId, stance: "supports" })),
    quote: null,
    ...patch,
  });
  const add = async (data: ClaimInput, eventId = launch) =>
    facts.addFactClaim(db, actor, eventId, { version: (await get(eventId)).version, data });
  const review = async (id: string, state = "verified", eventId = launch) =>
    facts.reviewFactClaim(db, actor, eventId, {
      version: (await get(eventId)).version,
      id,
      review: state,
      reason: "Fixture manual review of cited evidence",
    });
  let docId = "",
    factId = "";
  await t.test(
    "build is idempotent, RSS candidates are unverified and insufficient evidence returns no drafting claims",
    async () => {
      const card = await facts.buildFactCard(db, actor, launch);
      assert.equal(card.sources.length, 4);
      assert.equal(card.claims.length, 0);
      assert.equal(card.gate.allowed, false);
      await facts.buildFactCard(db, actor, launch);
      assert.equal((await get()).sources.length, 4);
      const denied = await facts.prepareDraftingInput(db, actor, launch);
      assert.equal(denied.allowed, false);
      assert.deepEqual(denied.claims, []);
      await assert.rejects(facts.requireDraftingFacts(db, actor, launch), {
        code: "INSUFFICIENT_EVIDENCE",
      });
    },
  );
  await t.test(
    "duplicate canonical works do not become independent evidence; actual distinct sources can be reviewed",
    async () => {
      for (const s of (await get()).sources) {
        await facts.saveFactSource(db, actor, launch, {
          version: (await get()).version,
          id: s.id,
          data: {
            ...sourceInput(s.data.medium, {
              documentType: "reporting",
              officialConfirmed: false,
              officialNote: "",
              excerpt: "",
              allowQuotes: false,
              quoteLimit: 0,
            }),
            url: s.url,
          },
        });
      }
      let card = await get();
      const first = card.sources[0]!,
        duplicate = card.sources.find((s) => s.id !== first.id && s.originKey === first.originKey)!;
      const other = card.sources.find(
        (s) =>
          s.originKey !== first.originKey &&
          s.data.organizationGroup !== first.data.organizationGroup,
      )!;
      let c = await add(claim([first.id, duplicate.id]));
      await review(c.id);
      assert.equal((await get()).claims[0]!.confidence, "single_source");
      assert.equal((await facts.prepareDraftingInput(db, actor, launch)).allowed, false);
      await review(c.id, "rejected");
      c = await add(claim([first.id, other.id]));
      factId = c.id;
      await review(factId);
      const prepared = await facts.requireDraftingFacts(db, actor, launch);
      assert.equal(prepared.claims.length, 1);
      assert.ok(prepared.claims[0]!.citations.every((c) => c.url && c.observedAt));
    },
  );
  await t.test(
    "official specs and figures require literal authorized evidence and all major claims need support",
    async () => {
      const old = (await get()).version;
      docId = (
        await facts.saveFactSource(db, actor, launch, {
          version: old,
          id: null,
          data: sourceInput("official-spec"),
        })
      ).id;
      await assert.rejects(
        facts.saveFactSource(db, actor, launch, {
          version: old,
          id: null,
          data: sourceInput("stale"),
        }),
        { code: "CONFLICT" },
      );
      await assert.rejects(
        facts.saveFactSource(db, actor, launch, {
          version: (await get()).version,
          id: null,
          data: sourceInput("official-spec"),
        }),
        { code: "DUPLICATE_SOURCE" },
      );
      const invalid = await add(
        claim([docId], {
          kind: "figure",
          predicate: "potencia",
          value: "150",
          unit: "kW",
          statement: "Potencia de 150 kW",
        }),
      );
      await assert.rejects(review(invalid.id), { code: "INSUFFICIENT_EVIDENCE" });
      assert.equal((await facts.prepareDraftingInput(db, actor, launch)).allowed, false);
      await review(invalid.id, "rejected");
      const good = await add(
        claim([docId], {
          kind: "specification",
          predicate: "potencia",
          value: "140",
          unit: "kW",
          statement: "Potencia de 140 kW",
        }),
      );
      await review(good.id);
      assert.equal(
        (await get()).claims.find((c) => c.id === good.id)!.confidence,
        "primary_reviewed",
      );
    },
  );
  await t.test(
    "contradictions block drafting until a human resolves the incompatible assertion",
    async () => {
      const alt = (
        await facts.saveFactSource(db, actor, launch, {
          version: (await get()).version,
          id: null,
          data: sourceInput("conflicting-spec", { excerpt: "Potencia 150 kW, dato de fixture." }),
        })
      ).id;
      const c = await add(
        claim([alt], {
          kind: "specification",
          predicate: "potencia",
          value: "150",
          unit: "kW",
          statement: "Potencia de 150 kW",
        }),
      );
      await review(c.id);
      assert.equal((await get()).conflicts.length, 1);
      const prepared = await facts.prepareDraftingInput(db, actor, launch);
      assert.equal(prepared.allowed, false);
      assert.deepEqual(prepared.claims, []);
      await review(c.id, "rejected");
      assert.equal((await get()).conflicts.length, 0);
      assert.equal((await facts.prepareDraftingInput(db, actor, launch)).allowed, true);
    },
  );
  await t.test(
    "exact attributed quotes use source ranges and revocation makes the review stale without retaining another text copy",
    async () => {
      const card = await get(),
        s = card.sources.find((s) => s.id === docId)!,
        start = s.text.indexOf("Declaración");
      const c = await add(
        claim([docId], {
          kind: "quote",
          subject: "Vocero fixture",
          predicate: "declaración",
          value: "",
          statement: "",
          scope: "Conferencia fixture",
          quote: { sourceId: docId, start, end: s.text.length },
        }),
      );
      await review(c.id);
      const prepared = await facts.requireDraftingFacts(db, actor, launch);
      assert.equal(
        prepared.claims.find((x) => x.id === c.id)!.quote,
        "Declaración literal de fixture.",
      );
      assert.equal(
        JSON.stringify(
          (await db.query("SELECT data FROM factual_claims WHERE id=$1", [c.id])).rows[0].data,
        ).includes("Declaración literal de fixture."),
        false,
      );
      await facts.saveFactSource(db, actor, launch, {
        version: (await get()).version,
        id: docId,
        data: { ...s.data, authorized: false, allowQuotes: false, quoteLimit: 0 },
      });
      assert.equal((await get()).claims.find((x) => x.id === c.id)!.quoteText, null);
      assert.equal((await facts.prepareDraftingInput(db, actor, launch)).allowed, false);
      assert.equal(
        (
          await db.query("SELECT data->>'excerpt' AS excerpt FROM factual_sources WHERE id=$1", [
            docId,
          ])
        ).rows[0].excerpt,
        "",
      );
    },
  );
  await t.test(
    "safety and recall require human review tied to current evidence; gaps and source expiry abstain",
    async () => {
      await facts.buildFactCard(db, actor, safety);
      const d = (
        await facts.saveFactSource(db, actor, safety, {
          version: (await get(safety)).version,
          id: null,
          data: sourceInput("safety-report", {
            documentType: "press_release",
            excerpt: "Retiro de seguridad comunicado por el organismo fixture.",
          }),
        })
      ).id;
      const c = await add(
        claim([d], {
          subject: "Ford Mustang",
          predicate: "retiro",
          value: "preventivo",
          statement: "Se informó un retiro preventivo de seguridad",
        }),
        safety,
      );
      await review(c.id, "verified", safety);
      assert.ok((await get(safety)).risks.includes("retiros"));
      assert.equal((await facts.prepareDraftingInput(db, actor, safety)).allowed, false);
      await facts.reviewSensitiveFactCard(db, actor, safety, {
        version: (await get(safety)).version,
        reason: "Human fixture safety review completed without inferring blame",
      });
      assert.equal((await facts.prepareDraftingInput(db, actor, safety)).allowed, true);
      await facts.saveFactGaps(db, actor, safety, {
        version: (await get(safety)).version,
        gaps: [
          { description: "Falta alcance exacto", blocking: true, resolved: false, resolution: "" },
        ],
      });
      assert.equal((await facts.prepareDraftingInput(db, actor, safety)).allowed, false);
      const source = (await get(safety)).sources.find((s) => s.id === d)!;
      await db.query(
        "UPDATE factual_sources SET data=jsonb_set(data,'{permissionExpiresAt}',to_jsonb($2::text)) WHERE id=$1",
        [d, new Date(Date.now() - 1000).toISOString()],
      );
      assert.equal((await get(safety)).sources.find((s) => s.id === source.id)!.available, false);
      assert.deepEqual((await facts.prepareDraftingInput(db, actor, safety)).claims, []);
    },
  );
  await t.test(
    "RSS revocation invalidates prior verification and no articles are created",
    async () => {
      const f = (await rss.feedDetail(db, actor, feeds[0]!)).feed;
      await rss.updateFeed(db, actor, f.id, f.lock_version, {
        ...input("facts-a"),
        authorized: false,
        state: "disabled",
      });
      assert.equal((await get()).claims.find((c) => c.id === factId)!.verificationCurrent, false);
      assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
      assert.ok(
        Number(
          (
            await db.query(
              "SELECT count(*) AS n FROM cms_audit WHERE action='fact_drafting_abstained'",
            )
          ).rows[0].n,
        ) > 0,
      );
    },
  );
  await t.test("server rejects writer role and cross-origin drafting requests", async () => {
    await assert.rejects(facts.buildFactCard(db, writer, launch), { code: "FORBIDDEN" });
    await assert.rejects(facts.prepareDraftingInput(db, writer, launch), { code: "FORBIDDEN" });
    process.env.CMS_DATABASE_URL = url.href;
    process.env.APP_ENV = "development";
    const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
    const req = async (path: string, options: RequestInit = {}) =>
      (await handleCmsRequest(new Request(`http://localhost/api/cms${path}`, options)))!;
    assert.equal((await req(`/facts/${launch}`)).status, 401);
    const sign = await req("/login", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ email: "writer@example.test", password }),
    });
    const cookie = sign.headers.get("set-cookie")!.split(";")[0]!;
    assert.equal((await req(`/facts/${launch}`, { headers: { Cookie: cookie } })).status, 403);
    assert.equal(
      (
        await req(`/facts/${launch}/prepare`, {
          method: "POST",
          headers: { Cookie: cookie, Origin: "https://foreign.example" },
          body: "{}",
        })
      ).status,
      403,
    );
    const { getCmsPool } = await import("../src/features/cms/database.server.ts");
    await getCmsPool().end();
  });
});
