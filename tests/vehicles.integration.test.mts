import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import * as vehicles from "../src/features/vehicles/service.server.ts";
import { publicVehicleCatalog, publicVehicleById } from "../src/features/vehicles/public.server.ts";
import { publicArticleBySlug } from "../src/features/magazine/public.server.ts";
import { vehicleFixture } from "./helpers/vehicle-fixture.mjs";
import { approveQualityFixture } from "./helpers/quality-fixture.mjs";
import type { VehicleDocument } from "../src/features/vehicles/model.ts";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `vehicle_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
await test("versioned vehicle universe, documented data and public news links", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  for (const role of ["redactor", "editor"] as const)
    await cms.createUser(db, admin, {
      email: `${role}@example.test`,
      name: `Fixture ${role}`,
      password,
      role,
    });
  const writer = (await login(db, "redactor@example.test", password)).actor,
    editor = (await login(db, "editor@example.test", password)).actor;
  const fx = await vehicleFixture(db, admin, writer);
  const detail = () => vehicles.vehicleDetail(db, admin, fx.variant.id);
  const review = async (id: string, decision: "publish" | "reject" | "withdraw" = "publish") =>
    vehicles.reviewVehicle(db, editor, id, {
      version: (await vehicles.vehicleDetail(db, editor, id)).lock_version,
      decision,
      reason: "Revisión independiente explícita de fixture aislada",
    });
  const save = async (id: string, document: VehicleDocument) => {
    const d = await vehicles.vehicleDetail(db, admin, id);
    return vehicles.saveVehicle(db, admin, {
      id,
      version: d.lock_version,
      kind: d.kind,
      parentId: d.parent_id,
      slug: d.slug,
      document,
      reason: "Cambio documentado y revisado en prueba aislada",
    });
  };
  await t.test(
    "unpublished catalog is empty and sources cannot be forged by writer roles",
    async () => {
      assert.deepEqual((await publicVehicleCatalog(db)).vehicles, []);
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "not_found");
      await assert.rejects(
        vehicles.saveVehicleSource(
          db,
          { ...writer, role: "superadministrador" },
          { data: fx.sourceData, reason: "Intento sin permiso real del servidor" },
        ),
        { code: "FORBIDDEN" },
      );
    },
  );
  await t.test(
    "hierarchy and specification scopes are enforced on server and database",
    async () => {
      await assert.rejects(
        vehicles.saveVehicle(db, writer, {
          kind: "variant",
          parentId: fx.brand.id,
          slug: "bad-parent",
          document: fx.document("No válido"),
          reason: "Prueba de padre inválido documentada",
        }),
        { code: "VEHICLE_PARENT" },
      );
      await assert.rejects(
        vehicles.saveVehicle(db, writer, {
          kind: "brand",
          parentId: null,
          slug: "bad-scope",
          document: fx.variantDoc,
          reason: "Prueba de especificaciones fuera de versión",
        }),
        { code: "VEHICLE_SCOPE" },
      );
      await assert.rejects(
        db.query(
          "INSERT INTO vehicle_entities(kind,parent_id,slug,owner_id) VALUES('model',$1,'invalid-sql',$2)",
          [fx.generation.id, writer.id],
        ),
        { code: "23514" },
      );
    },
  );
  await t.test("parents must be public and approval must be independent", async () => {
    await assert.rejects(fx.publish(fx.model.id), { code: "VEHICLE_PARENT" });
    const own = await vehicles.saveVehicle(db, admin, {
      kind: "brand",
      parentId: null,
      slug: "own-review",
      document: fx.document("Fixture sin autoaprobación"),
      reason: "Crear fixture para probar revisión independiente",
    });
    await assert.rejects(fx.publish(own.id), { code: "INDEPENDENT_REVIEW" });
    for (const e of [fx.brand, fx.model, fx.generation, fx.variant]) await fx.publish(e.id);
    const result = await publicVehicleById(fx.variant.id, db);
    assert.equal(result.status, "found");
    if (result.status !== "found") throw new Error("Expected public vehicle");
    assert.equal(result.vehicle.parents.length, 3);
    assert.equal(
      result.vehicle.document.specifications.find((s) => s.key === "powerKw")!.value,
      null,
    );
    assert.equal(
      result.vehicle.document.specifications.find((s) => s.key === "consumptionL100Km")!.value,
      0,
    );
    assert.equal(result.vehicle.document.specifications.find((s) => s.key === "abs")!.value, false);
    assert.equal(result.vehicle.document.prices[0]!.currency, "MXN");
    assert.equal(result.vehicle.document.prices[1]!.validUntil, "2025-01-31");
    assert.equal(result.news.length, 0);
  });
  await t.test(
    "editing preserves public snapshot and concurrent stale writes are rejected",
    async () => {
      const before = await detail();
      await assert.rejects(
        vehicles.saveVehicle(db, writer, {
          id: before.id,
          version: before.lock_version,
          kind: before.kind,
          parentId: before.parent_id,
          slug: before.slug,
          document: fx.variantDoc,
          reason: "Redactor no altera una revisión pública",
        }),
        { code: "FORBIDDEN" },
      );
      await save(fx.variant.id, { ...fx.variantDoc, name: "FIXTURE Versión revisada" });
      const prior = await publicVehicleById(fx.variant.id, db);
      assert.equal(prior.status, "found");
      if (prior.status === "found") assert.equal(prior.vehicle.name, "FIXTURE Versión");
      await assert.rejects(
        vehicles.saveVehicle(db, admin, {
          id: before.id,
          version: before.lock_version,
          kind: before.kind,
          parentId: before.parent_id,
          slug: before.slug,
          document: fx.variantDoc,
          reason: "Conflicto de edición simultánea en fixture",
        }),
        { code: "CONFLICT" },
      );
      await review(fx.variant.id);
      const after = await detail();
      assert.equal(after.revisions.length, 2);
      assert.equal(after.reviews.length, 2);
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "found");
    },
  );
  await t.test(
    "revision, source and review histories are immutable; identities cannot move",
    async () => {
      await assert.rejects(
        db.query("UPDATE vehicle_revisions SET change_summary='rewrite' WHERE entity_id=$1", [
          fx.variant.id,
        ]),
        /immutable|inmutable/i,
      );
      await assert.rejects(
        db.query("DELETE FROM vehicle_source_revisions WHERE id=$1", [fx.source.revisionId]),
        /immutable|inmutable/i,
      );
      await assert.rejects(db.query("DELETE FROM vehicle_reviews"), /immutable|inmutable/i);
      await assert.rejects(
        db.query("UPDATE vehicle_entities SET parent_id=$2 WHERE id=$1", [
          fx.variant.id,
          fx.brand.id,
        ]),
        /immutable/i,
      );
    },
  );
  let articleId = "";
  await t.test(
    "public news and vehicle links use only the published article revision",
    async () => {
      const refs = await cms.references(db, admin);
      await cms.addReference(db, admin, "source", {
        title: "Fixture noticia",
        url: "https://news.example.test/fixture",
        license: "Fixture autorizada solo para pruebas",
        verified: true,
      });
      const source = (await cms.references(db, admin)).sources[0]!;
      articleId = await cms.createArticle(db, writer, {
        title: "Noticia sintética de vehículo",
        slug: "noticia-vehiculo-fixture",
        excerpt: "Fixture local sin afirmaciones externas.",
        authorId: refs.authors.find((a) => a.user_id === writer.id)!.id,
        categoryId: refs.terms.find((t) => t.kind === "category")!.id,
        tagIds: [],
        sourceIds: [source.id],
        vehicleIds: [fx.variant.id],
        blocks: [{ type: "paragraph", text: "Texto breve exclusivamente para prueba aislada." }],
      });
      let a = await cms.articleDetail(db, writer, articleId);
      await cms.transition(db, writer, articleId, a.lock_version, "requires_verification");
      await approveQualityFixture(db, admin, articleId);
      a = await cms.articleDetail(db, admin, articleId);
      await cms.transition(db, admin, articleId, a.lock_version, "approved");
      a = await cms.articleDetail(db, admin, articleId);
      await cms.transition(db, admin, articleId, a.lock_version, "published");
      const vehicle = await publicVehicleById(fx.variant.id, db),
        brand = await publicVehicleById(fx.brand.id, db),
        news = await publicArticleBySlug("noticia-vehiculo-fixture", db);
      assert.equal(vehicle.status, "found");
      assert.equal(brand.status, "found");
      assert.equal(news.status, "found");
      if (vehicle.status === "found") assert.equal(vehicle.news[0]!.id, articleId);
      if (brand.status === "found") assert.equal(brand.news[0]!.id, articleId);
      if (news.status === "found") assert.equal(news.article.vehicles![0]!.id, fx.variant.id);
      a = await cms.articleDetail(db, admin, articleId);
      await cms.saveArticle(db, admin, articleId, a.lock_version, {
        ...a.revision.document,
        vehicleIds: [],
      });
      const still = await publicVehicleById(fx.variant.id, db);
      if (still.status !== "found") throw new Error("Vehicle hidden unexpectedly");
      assert.equal(still.news[0]!.id, articleId);
      await assert.rejects(db.query("DELETE FROM vehicle_article_links"), /immutable|inmutable/i);
    },
  );
  await t.test("expired evidence and unlicensed gallery data cannot be published", async () => {
    const expired = await vehicles.saveVehicleSource(db, admin, {
      data: {
        ...fx.sourceData,
        checkedAt: new Date(Date.now() - 20000).toISOString(),
        expiresAt: new Date(Date.now() - 10000).toISOString(),
      },
      reason: "Fuente expirada intencionalmente en prueba aislada",
    });
    const d = {
      ...fx.document("Fixture expirada"),
      nameEvidence: { ...fx.evidence, sourceRevisionId: expired.revisionId },
    };
    const v = await vehicles.saveVehicle(db, writer, {
      kind: "brand",
      parentId: null,
      slug: "expired-source",
      document: d,
      reason: "Prueba de bloqueo por expiración documental",
    });
    await assert.rejects(fx.publish(v.id), { code: "VEHICLE_EVIDENCE" });
    await assert.rejects(
      save(fx.variant.id, {
        ...fx.variantDoc,
        gallery: [
          {
            mediaId: randomBytes(16)
              .toString("hex")
              .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"),
            caption: "No registrado",
            evidence: fx.evidence,
          },
        ],
      }),
      { code: "VEHICLE_MEDIA" },
    );
  });
  await t.test(
    "revocation hides all dependent snapshots and never silently reactivates old evidence",
    async () => {
      let source = (await vehicles.vehicleBoard(db, admin)).sources.find(
        (s) => s.id === fx.source.id,
      )!;
      await vehicles.saveVehicleSource(db, admin, {
        id: source.id,
        version: source.lock_version,
        data: { ...fx.sourceData, authorized: false },
        reason: "Revocar permiso de fixture para validar ocultación",
      });
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "not_found");
      const news = await publicArticleBySlug("noticia-vehiculo-fixture", db);
      assert.equal(news.status, "found");
      if (news.status === "found") assert.deepEqual(news.article.vehicles, []);
      source = (await vehicles.vehicleBoard(db, admin)).sources.find((s) => s.id === fx.source.id)!;
      const renewed = await vehicles.saveVehicleSource(db, admin, {
        id: source.id,
        version: source.lock_version,
        data: fx.sourceData,
        reason: "Renovar permiso requiere nueva revisión de datos",
      });
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "not_found");
      const replace = (d: VehicleDocument) =>
        JSON.parse(
          JSON.stringify(d).replaceAll(fx.source.revisionId, renewed.revisionId),
        ) as VehicleDocument;
      for (const e of [fx.brand, fx.model, fx.generation, fx.variant]) {
        const v = await vehicles.vehicleDetail(db, admin, e.id);
        await save(e.id, replace(v.revisions[0]!.document));
        await review(e.id);
      }
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "found");
      assert.equal(
        Number(
          (
            await db.query(
              "SELECT count(*) AS n FROM vehicle_source_revisions WHERE source_id=$1",
              [fx.source.id],
            )
          ).rows[0].n,
        ),
        3,
      );
    },
  );
  await t.test(
    "public projections omit permission notes, users and drafts; withdrawal hides descendants",
    async () => {
      const result = await publicVehicleById(fx.variant.id, db);
      assert.equal(result.status, "found");
      const serialized = JSON.stringify(result);
      assert.equal(serialized.includes("authorizationNote"), false);
      assert.equal(serialized.includes("created_by"), false);
      assert.equal(serialized.includes(password), false);
      await review(fx.model.id, "withdraw");
      assert.equal((await publicVehicleById(fx.variant.id, db)).status, "not_found");
      assert.equal(
        (await publicVehicleCatalog(db)).vehicles.some((v) => v.id === fx.variant.id),
        false,
      );
    },
  );
  await t.test("HTTP uses real sessions and same-origin protection", async () => {
    process.env["APP_ENV"] = "development";
    process.env["CMS_DATABASE_URL"] = connection.href;
    const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
    const { getCmsPool } = await import("../src/features/cms/database.server.ts");
    t.after(() => getCmsPool().end());
    const session = await login(db, "admin@example.test", password),
      cookie = `zona_cms_session=${session.token}`;
    assert.equal(
      (await handleCmsRequest(new Request("http://localhost/api/cms/vehicles")))!.status,
      401,
    );
    assert.equal(
      (await handleCmsRequest(
        new Request("http://localhost/api/cms/vehicles/sources", {
          method: "POST",
          headers: {
            cookie,
            origin: "https://other.example.test",
            "content-type": "application/json",
          },
          body: "{}",
        }),
      ))!.status,
      403,
    );
    assert.equal(
      (await handleCmsRequest(
        new Request("http://localhost/api/cms/vehicles", { headers: { cookie } }),
      ))!.status,
      200,
    );
  });
});
