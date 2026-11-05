import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { searchPublic, publicComparison } from "../src/features/tools/search.server.ts";
import {
  vehicleBoard,
  vehicleDetail,
  saveVehicle,
  saveVehicleSource,
} from "../src/features/vehicles/service.server.ts";
import { toolsFixture } from "./helpers/tools-fixture.mjs";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `tools_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
await test("reader tools query the actual published database and compare documented scopes", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture tools admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  await t.test("empty search and catalog show no fabricated results", async () => {
    const d = await searchPublic({ q: "vehículo" }, db);
    assert.equal(d.status, "ready");
    assert.deepEqual(d.articles, []);
    assert.deepEqual(d.vehicles, []);
    assert.equal((await publicComparison({}, db)).status, "needs_selection");
  });
  const fx = await toolsFixture(db, admin, writer),
    ids = [fx.vf.variant.id, fx.second.id],
    scope = { ids: ids.join(","), country: "MX", year: "2026", currency: "MXN" };
  await t.test("article search covers body and accents while excluding drafts", async () => {
    const d = await searchPublic({ q: "magnetismo", type: "articles" }, db);
    assert.equal(d.status, "ready");
    assert.deepEqual(
      d.articles.map((a) => a.id),
      [fx.article],
    );
    const accented = await searchPublic({ q: "VERSIÓN", type: "variants" }, db);
    assert.equal(accented.vehicles.length, 3);
    assert.equal((await searchPublic({ q: "PRIVATE_SEARCH_CANARY" }, db)).articles.length, 0);
  });
  await t.test(
    "brand/model terms find published variants and explicitly linked articles",
    async () => {
      const brand = await searchPublic({ q: "Marca", type: "brands" }, db);
      assert.deepEqual(
        brand.vehicles.map((v) => v.id),
        [fx.vf.brand.id],
      );
      const model = await searchPublic({ q: "Modelo", type: "models" }, db);
      assert.deepEqual(
        model.vehicles.map((v) => v.id),
        [fx.vf.model.id],
      );
      const articles = await searchPublic({ q: "Marca", type: "articles" }, db);
      assert.deepEqual(
        articles.articles.map((a) => a.id),
        [fx.related],
      );
      assert.ok(brand.vehicles[0]!.path.includes("fixture-marca"));
    },
  );
  await t.test("draft changes do not alter searchable public names or article text", async () => {
    let a = await cms.articleDetail(db, admin, fx.article);
    await cms.saveArticle(db, admin, a.id, a.lock_version, {
      ...a.revision.document,
      title: "PRIVATE_ARTICLE_CHANGE",
      blocks: [{ type: "paragraph", text: "PRIVATE_ARTICLE_CHANGE" }],
    });
    const v = await vehicleDetail(db, admin, fx.vf.model.id);
    await saveVehicle(db, admin, {
      id: v.id,
      version: v.lock_version,
      kind: v.kind,
      parentId: v.parent_id,
      slug: v.slug,
      document: { ...v.revisions[0]!.document, name: "PRIVATE_MODEL_CHANGE" },
      reason: "Probar aislamiento del nombre público frente a borrador",
    });
    assert.equal(
      (await searchPublic({ q: "magnetismo", type: "articles" }, db)).articles[0]!.id,
      fx.article,
    );
    assert.equal((await searchPublic({ q: "PRIVATE_MODEL_CHANGE" }, db)).vehicles.length, 0);
    assert.equal(
      (await searchPublic({ q: "Modelo", type: "models" }, db)).vehicles[0]!.name,
      "FIXTURE Modelo",
    );
  });
  await t.test(
    "zero, false and missing values stay distinct in a two-version comparison",
    async () => {
      const d = await publicComparison(scope, db);
      assert.equal(d.status, "ready");
      assert.equal(d.vehicles.length, 2);
      const consumption = d.rows.find((r) => r.key === "consumptionL100Km")!;
      assert.equal(consumption.status, "different");
      assert.deepEqual(
        consumption.cells.map((c) => c.text),
        ["0", "5"],
      );
      assert.equal(d.rows.find((r) => r.key === "powerKw")!.status, "incomplete");
      assert.deepEqual(
        d.rows.find((r) => r.key === "abs")!.cells.map((c) => c.text),
        ["No", "Sí"],
      );
      assert.ok(consumption.cells.every((c) => !!c.evidence));
    },
  );
  await t.test(
    "three versions flag incompatible conditions instead of declaring a winner",
    async () => {
      const d = await publicComparison({ ...scope, ids: [...ids, fx.third.id].join(",") }, db);
      assert.equal(d.status, "ready");
      assert.equal(d.rows.find((r) => r.key === "consumptionL100Km")!.status, "not_comparable");
      assert.equal(d.rows.find((r) => r.key === "price")!.status, "different_partial");
      assert.equal(d.rows.find((r) => r.key === "price")!.cells[2]!.known, false);
    },
  );
  await t.test("market, year and currency are not inferred or converted", async () => {
    assert.equal((await publicComparison({ ids: scope.ids }, db)).status, "needs_scope");
    const d = await publicComparison({ ...scope, country: "CO" }, db);
    assert.ok(d.rows.every((r) => r.cells.every((c) => !c.known)));
    const other = await publicComparison({ ...scope, currency: "USD" }, db);
    assert.ok(other.rows.find((r) => r.key === "price")!.cells.every((c) => !c.known));
  });
  await t.test(
    "invalid selections and query injection fail safely without substitute data",
    async () => {
      assert.equal(
        (
          await publicComparison(
            { ...scope, ids: [...ids, fx.third.id, fx.vf.brand.id].join(",") },
            db,
          )
        ).status,
        "invalid",
      );
      assert.equal(
        (await publicComparison({ ...scope, ids: `${ids[0]},${ids[0]}` }, db)).status,
        "invalid",
      );
      assert.equal(
        (await publicComparison({ ...scope, ids: `${ids[0]},${fx.vf.brand.id}` }, db)).status,
        "missing",
      );
      const injection = await searchPublic({ q: "' OR 1=1 --", type: "articles" }, db);
      assert.equal(injection.status, "ready");
      assert.equal(injection.articles.length, 0);
      assert.equal((await searchPublic({ q: ["foo", "bar"] }, db)).status, "invalid");
    },
  );
  await t.test("search index contains editorial body text, not block type vocabulary", async () => {
    const words = (
      await db.query(
        "SELECT editorial_article_search_text(document) AS text FROM cms_revisions WHERE article_id=$1 ORDER BY version LIMIT 1",
        [fx.article],
      )
    ).rows[0].text;
    assert.ok(words.includes("Magnetismo"));
    assert.ok(!words.includes("paragraph"));
    assert.ok(
      (
        await db.query(
          "SELECT 1 FROM pg_indexes WHERE schemaname=$1 AND indexname='cms_revision_search_spanish_idx'",
          [schema],
        )
      ).rowCount,
    );
  });
  await t.test("archive and source revocation immediately change search/comparison", async () => {
    await cms.verifySource(db, admin, fx.sf.source.id, false);
    assert.equal(
      (await searchPublic({ q: "magnetismo", type: "articles" }, db)).articles.length,
      0,
    );
    const source = (await vehicleBoard(db, admin)).sources.find((s) => s.id === fx.vf.source.id)!;
    await saveVehicleSource(db, admin, {
      id: source.id,
      version: source.lock_version,
      data: { ...fx.vf.sourceData, authorized: false },
      reason: "Revocar fuente sintética para probar herramientas públicas",
    });
    assert.equal((await searchPublic({ q: "Marca" }, db)).vehicles.length, 0);
    const d = await publicComparison(scope, db);
    assert.equal(d.status, "missing");
    assert.deepEqual(d.rows, []);
  });
  await t.test("database outage is explicit rather than fake empty success", async () => {
    const broken = {
      connect: async () => {
        throw new Error("Fixture outage");
      },
    } as unknown as pg.Pool;
    assert.equal((await searchPublic({ q: "modelo" }, broken)).status, "unavailable");
    assert.equal((await publicComparison(scope, broken)).status, "unavailable");
  });
});
