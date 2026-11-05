import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import * as business from "../src/features/business/service.server.ts";
import { handleBusinessRequest } from "../src/features/business/http.server.ts";
import { publicArticleBySlug } from "../src/features/magazine/public.server.ts";
import { seoFixture } from "./helpers/seo-fixture.mjs";
const url = process.env.CMS_TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `business_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
await test("consented first-party analytics and declared commerce use real PostgreSQL", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture business admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  for (const [email, role] of [
    ["writer@example.test", "redactor"],
    ["editor@example.test", "editor"],
  ] as const)
    await cms.createUser(db, admin, { email, name: "Fixture business user", password, role });
  const writer = (await login(db, "writer@example.test", password)).actor,
    editor = (await login(db, "editor@example.test", password)).actor;
  const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
    handleBusinessRequest(
      new Request(`http://localhost${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost", ...headers },
        body: JSON.stringify(data),
      }),
      db,
    ) as Promise<Response>;
  const settings = {
    version: 1,
    analyticsPaused: false,
    dailyLimit: 5000,
    commercialEnabled: true,
    controllerName: "Responsable original de fixture aislado",
    privacyContact: "privacy@example.test",
    commercialNotice:
      "Aviso original de prueba: datos solo para contestar esta consulta, sin cesión externa ni marketing. Retirada con código o contacto de privacidad.",
    retentionDays: 30,
    reason: "Configuración autorizada solo de fixture aislado",
  };
  const lead = {
    requestId: randomUUID(),
    erasureToken: randomBytes(32).toString("hex"),
    name: "Fixture lector",
    email: "reader@example.test",
    company: "Fixture",
    message: "Consulta comercial original de prueba aislada",
    consent: true,
    noticeVersion: 2,
  };
  await t.test(
    "empty registries do not fabricate traffic, revenue, ads or active contact collection",
    async () => {
      const b = await business.board(db, admin);
      assert.deepEqual(b.daily, []);
      assert.deepEqual(b.events, []);
      assert.equal(b.revenue, null);
      assert.deepEqual(await business.publicSlots(db), []);
      assert.equal((await business.publicBusiness(db)).enabled, false);
      await assert.rejects(() => business.receiveLead(db, lead), {
        status: 503,
        code: "COMMERCIAL_DISABLED",
      });
      assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 0);
    },
  );
  let token: string, cookie: string, csrf: string;
  await t.test(
    "HTTP requires explicit consent, same origin and a CSRF token before recording",
    async () => {
      assert.equal((await post("/api/insights/session", {})).status, 401);
      assert.equal(
        (await post("/api/insights/event", { id: randomUUID(), event: "page_view", page: "home" }))
          .status,
        401,
      );
      assert.equal(
        (await post("/api/insights/consent", { consent: false, version: 1 })).status,
        400,
      );
      assert.equal(
        (
          await post(
            "/api/insights/consent",
            { consent: true, version: 1 },
            { origin: "https://attacker.example.test" },
          )
        ).status,
        403,
      );
      const r = await post("/api/insights/consent", { consent: true, version: 1 });
      cookie = r.headers.get("set-cookie")!.split(";")[0]!;
      token = cookie.split("=")[1]!;
      csrf = (await r.json()).csrf;
      assert.match(r.headers.get("set-cookie")!, /Path=\/api\/insights; HttpOnly; SameSite=Strict/);
      await db.query(
        "UPDATE insights_visitors SET expires_at=now()+interval '1 hour' WHERE token_hash=$1",
        [business.hash(token)],
      );
      const renewed = await post(
        "/api/insights/consent",
        { consent: true, version: 1 },
        { cookie },
      );
      assert.equal(renewed.status, 200);
      assert.ok(
        (
          await db.query(
            "SELECT 1 FROM insights_visitors WHERE token_hash=$1 AND expires_at>now()+interval '29 days'",
            [business.hash(token)],
          )
        ).rowCount,
      );
      const stored = (await db.query("SELECT * FROM insights_visitors")).rows[0];
      assert.equal(stored.token_hash, business.hash(token));
      assert.notEqual(stored.token_hash, token);
      assert.equal(
        (
          await post(
            "/api/insights/event",
            { id: randomUUID(), event: "page_view", page: "home" },
            { cookie },
          )
        ).status,
        403,
      );
      const ok = await post(
        "/api/insights/event",
        { id: randomUUID(), event: "page_view", page: "home" },
        { cookie, "x-insights-csrf": csrf },
      );
      assert.equal(ok.status, 200);
      assert.equal(ok.headers.get("cache-control"), "no-store, private");
    },
  );
  await t.test("browser privacy signals and strict dimensions reject collection", async () => {
    for (const h of [{ "sec-gpc": "1" }, { dnt: "1" }])
      assert.equal(
        (await post("/api/insights/consent", { consent: true, version: 1 }, h)).status,
        403,
      );
    assert.equal(
      (
        await post(
          "/api/insights/event",
          { id: randomUUID(), event: "page_view", page: "home", query: "private@example.test" },
          { cookie, "x-insights-csrf": csrf },
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await post(
          "/api/insights/event",
          { id: randomUUID(), event: "page_view", page: "home" },
          { cookie, "x-insights-csrf": csrf, dnt: "1" },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await post(
          "/api/insights/event",
          { padding: "x".repeat(9000) },
          { cookie, "x-insights-csrf": csrf },
        )
      ).status,
      413,
    );
  });
  await t.test(
    "event UUID deduplicates concurrency and dashboard sums only actual accepted events",
    async () => {
      const id = randomUUID();
      const out = await Promise.all(
        Array.from({ length: 6 }, () =>
          business.recordEvent(db, business.hash(token), {
            id,
            event: "affiliate_click",
            page: "article",
          }),
        ),
      );
      assert.equal(out.filter((x) => x.recorded).length, 1);
      const b = await business.board(db, editor);
      assert.equal(b.daily.length, 1);
      assert.equal(b.daily[0].views, 1);
      assert.equal(b.daily[0].interactions, 1);
      assert.equal(b.daily[0].sessions, 1);
    },
  );
  await t.test("revocation cannot race an event into retaining erased analytics", async () => {
    await Promise.allSettled([
      business.recordEvent(db, business.hash(token), {
        id: randomUUID(),
        event: "tool_submit",
        page: "calculators",
      }),
      business.revoke(db, token),
    ]);
    assert.equal(
      (
        await db.query("SELECT 1 FROM insights_events WHERE visitor_hash=$1", [
          business.hash(token),
        ])
      ).rowCount,
      0,
    );
    assert.equal(
      (
        await post(
          "/api/insights/event",
          { id: randomUUID(), event: "page_view", page: "home" },
          { cookie, "x-insights-csrf": csrf },
        )
      ).status,
      401,
    );
  });
  await t.test(
    "real admin role and complete privacy notice are mandatory before collecting leads",
    async () => {
      await assert.rejects(() => business.configure(db, writer, settings), { status: 403 });
      await assert.rejects(() => business.configure(db, editor, settings), { status: 403 });
      await assert.rejects(() =>
        business.configure(db, admin, { ...settings, controllerName: "" }),
      );
      await business.configure(db, admin, settings);
      assert.equal((await business.publicBusiness(db)).version, 2);
      await assert.rejects(() => business.receiveLead(db, { ...lead, consent: false }));
      await assert.rejects(() => business.receiveLead(db, { ...lead, noticeVersion: 1 }), {
        status: 409,
        code: "NOTICE_CHANGED",
      });
    },
  );
  await t.test(
    "commercial consent persists idempotently without third-party delivery or analytics linkage",
    async () => {
      const a = await business.receiveLead(db, lead),
        b = await business.receiveLead(db, lead);
      assert.equal(a.received, true);
      assert.equal(b.deliveredToThirdParty, false);
      assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 1);
      const r = (await db.query("SELECT * FROM business_leads WHERE id=$1", [lead.requestId]))
        .rows[0];
      assert.equal(r.erasure_hash, business.hash(lead.erasureToken));
      assert.equal(r.notice_snapshot.controller, settings.controllerName);
      assert.equal(r.notice_version, 2);
      assert.ok(!("visitor_hash" in r));
      await assert.rejects(
        () => business.receiveLead(db, { ...lead, erasureToken: "a".repeat(64) }),
        { status: 409 },
      );
    },
  );
  await t.test(
    "editorial viewers cannot read contacts or administer campaigns, administrators can",
    async () => {
      await assert.rejects(() => business.board(db, writer), { status: 403 });
      assert.deepEqual((await business.board(db, editor)).leads, []);
      assert.equal((await business.board(db, admin)).leads[0].email, lead.email);
      await assert.rejects(
        () =>
          business.deleteLeadByAdmin(
            db,
            editor,
            lead.requestId,
            "Prueba de borrado sin privilegios",
          ),
        { status: 403 },
      );
    },
  );
  await t.test(
    "self-erasure discloses no existence and requires a matching high-entropy code",
    async () => {
      assert.deepEqual(
        await business.eraseLead(db, { requestId: lead.requestId, erasureToken: "f".repeat(64) }),
        { erased: true },
      );
      assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 1);
      await business.eraseLead(db, { requestId: lead.requestId, erasureToken: lead.erasureToken });
      assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 0);
    },
  );
  await t.test(
    "only an approved original campaign becomes public, and closing removes it",
    async () => {
      const doc = {
        slot: "home-banner",
        sponsor: "Anunciante original de prueba",
        title: "Campaña original aislada",
        body: "Texto original de fixture",
        url: "https://merchant.example.test/campaign",
        startsAt: new Date(Date.now() - 1000).toISOString(),
        endsAt: new Date(Date.now() + 86400000).toISOString(),
        authorized: true,
      };
      await assert.rejects(() => business.createCampaign(db, editor, doc), { status: 403 });
      const c = await business.createCampaign(db, admin, doc);
      assert.deepEqual(await business.publicSlots(db), []);
      await business.campaignState(db, admin, c.id, {
        state: "active",
        reason: "Activación de campaña de fixture autorizada",
      });
      assert.equal((await business.publicSlots(db))[0].sponsor, doc.sponsor);
      await business.campaignState(db, admin, c.id, {
        state: "closed",
        reason: "Cerrar campaña aislada de prueba",
      });
      assert.deepEqual(await business.publicSlots(db), []);
    },
  );
  const sf = await seoFixture(db, admin, writer);
  await t.test(
    "affiliate disclosure is a reviewed public snapshot and incomplete affiliation blocks publication",
    async () => {
      const affiliate = {
        authorized: true,
        disclosure:
          "Acuerdo de fixture: podemos recibir una comisión por compra, sin alterar la revisión editorial.",
        links: [
          {
            label: "Visitar comercio de prueba",
            merchant: "Comercio de fixture",
            url: "https://merchant.example.test/affiliate",
          },
        ],
      };
      const id = await sf.create("afiliacion-declarada", { affiliate });
      await sf.publish(id);
      const r = await publicArticleBySlug("afiliacion-declarada", db);
      assert.equal(r.status, "found");
      if (r.status === "found") assert.deepEqual(r.article.affiliate, affiliate);
      let d = await cms.articleDetail(db, admin, id);
      await cms.saveArticle(
        db,
        admin,
        id,
        d.lock_version,
        {
          ...d.revision.document,
          affiliate: { ...affiliate, disclosure: "Borrador privado de cambio de afiliación" },
        },
        "Editar afiliación solo en revisión privada",
      );
      const unchanged = await publicArticleBySlug("afiliacion-declarada", db);
      if (unchanged.status === "found")
        assert.equal(unchanged.article.affiliate?.disclosure, affiliate.disclosure);
      const invalid = await sf.create("afiliacion-no-autorizada", {
        affiliate: { ...affiliate, authorized: false },
      });
      d = await cms.articleDetail(db, admin, invalid);
      await cms.transition(db, admin, invalid, d.lock_version, "requires_verification");
      d = await cms.articleDetail(db, admin, invalid);
      await assert.rejects(() => cms.transition(db, admin, invalid, d.lock_version, "approved"), {
        status: 400,
        code: "VERIFICATION_REQUIRED",
      });
    },
  );
  await t.test(
    "expiry cleanup deletes actual expired data without retaining a public aggregate",
    async () => {
      const s = await business.consent(db);
      await business.recordEvent(db, business.hash(s.token), {
        id: randomUUID(),
        event: "page_view",
        page: "home",
      });
      await db.query(
        "UPDATE insights_visitors SET expires_at=now()-interval '1 second' WHERE token_hash=$1",
        [business.hash(s.token)],
      );
      const l = { ...lead, requestId: randomUUID() };
      await business.receiveLead(db, l);
      await db.query("UPDATE business_leads SET expires_at=now()-interval '1 second' WHERE id=$1", [
        l.requestId,
      ]);
      await db.query(
        "INSERT INTO business_limits(scope,bucket,used) VALUES('old',now()-interval '3 days',1)",
      );
      const r = await business.cleanupBusiness(db);
      assert.ok((r.sessions ?? 0) >= 1 && (r.leads ?? 0) >= 1 && (r.counters ?? 0) >= 1);
      assert.equal((await db.query("SELECT 1 FROM insights_events")).rowCount, 0);
    },
  );
  await t.test(
    "shared limits persist denied requests and erasure works during pause or quota exhaustion",
    async () => {
      const s = await business.consent(db);
      const l = { ...lead, requestId: randomUUID() };
      await business.receiveLead(db, l);
      await business.configure(db, admin, {
        ...settings,
        version: 2,
        analyticsPaused: true,
        dailyLimit: 10,
      });
      await assert.rejects(
        () =>
          business.recordEvent(db, business.hash(s.token), {
            id: randomUUID(),
            event: "page_view",
            page: "home",
          }),
        { status: 503 },
      );
      await assert.rejects(() => business.consent(db), { status: 503 });
      await business.configure(db, admin, {
        ...settings,
        version: 3,
        analyticsPaused: false,
        dailyLimit: 10,
      });
      await assert.rejects(() => business.consent(db), { status: 429 });
      assert.ok(
        (
          await db.query(
            "SELECT used FROM business_limits WHERE scope='global' AND bucket=date_trunc('day',now())",
          )
        ).rows[0].used > 10,
      );
      const ownCookie = `zona_insights=${s.token}`;
      assert.equal((await post("/api/insights/revoke", {}, { cookie: ownCookie })).status, 200);
      await business.eraseLead(db, { requestId: l.requestId, erasureToken: l.erasureToken });
      assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 0);
    },
  );
});
