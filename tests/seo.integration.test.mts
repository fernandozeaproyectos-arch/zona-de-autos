import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import {
  publicArticleBySlug,
  publicListing,
  publicHomepage,
} from "../src/features/magazine/public.server.ts";
import { publicVehicleById } from "../src/features/vehicles/public.server.ts";
import { saveVehicleSource, vehicleBoard } from "../src/features/vehicles/service.server.ts";
import { handleSeoRequest } from "../src/features/seo/http.server.ts";
import { articleHead, vehicleHead } from "../src/features/seo/head.ts";
import { seoFixture } from "./helpers/seo-fixture.mjs";
import { vehicleFixture } from "./helpers/vehicle-fixture.mjs";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `seo_test_${randomBytes(8).toString("hex")}`,
  connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url }),
  db = new pg.Pool({ connectionString: connection.href }),
  password = randomBytes(24).toString("hex");
const context = { siteUrl: "https://zonadeautos.example.test", indexingEnabled: true };
await test("published SEO metadata, canonical sitemaps and rights stay consistent", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture admin SEO", password);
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
  const request = async (path: string, headers: Record<string, string> = {}) =>
    (await handleSeoRequest(new Request(context.siteUrl + path, { headers }), db, context))!;
  await t.test("empty content never yields fabricated sitemap URLs", async () => {
    const pages = await request("/sitemaps/pages.xml");
    assert.equal(pages.status, 200);
    assert.equal((await pages.text()).includes("<loc>"), false);
    const index = await request("/sitemap.xml");
    assert.equal(index.status, 200);
    assert.equal((await index.text()).includes("articles-1"), false);
    assert.equal(
      (await (await request("/robots.txt")).text()).includes(
        `Sitemap: ${context.siteUrl}/sitemap.xml`,
      ),
      true,
    );
  });
  await t.test("preview indexing is closed and does not need database access", async () => {
    const broken = {
      query: () => {
        throw new Error("Must not query preview database");
      },
    } as unknown as pg.Pool;
    const response = (await handleSeoRequest(
      new Request(context.siteUrl + "/sitemap.xml"),
      broken,
      { ...context, indexingEnabled: false },
    ))!;
    assert.equal((await response.text()).includes("<loc>"), false);
    const robots = (await handleSeoRequest(new Request(context.siteUrl + "/robots.txt"), broken, {
      ...context,
      indexingEnabled: false,
    }))!;
    assert.equal(await robots.text(), "User-agent: *\nDisallow: /\n");
  });
  await t.test(
    "migration preserves the earliest recorded publication without inventing legacy history",
    async () => {
      const legacySchema = `${schema}_legacy`,
        legacyUrl = new URL(connection.href);
      legacyUrl.searchParams.set("options", `-c search_path=${legacySchema}`);
      const legacy = new pg.Pool({ connectionString: legacyUrl.href });
      await control.query(`CREATE SCHEMA ${legacySchema}`);
      try {
        for (const f of readdirSync(new URL("../database/migrations/", import.meta.url))
          .filter((f) => f.endsWith(".sql") && !f.startsWith("0013_"))
          .sort())
          await legacy.query(
            readFileSync(new URL(`../database/migrations/${f}`, import.meta.url), "utf8"),
          );
        await bootstrap(legacy, "legacy@example.test", "Legacy fixture", password);
        const actor = (await login(legacy, "legacy@example.test", password)).actor;
        const author = (await legacy.query("SELECT id FROM cms_authors LIMIT 1")).rows[0].id,
          category = (await legacy.query("SELECT id FROM cms_terms WHERE kind='category' LIMIT 1"))
            .rows[0].id;
        const id = await cms.createArticle(legacy, actor, {
          title: "Legacy fixture",
          slug: "legacy-fixture",
          excerpt: "Fixture",
          authorId: author,
          categoryId: category,
          tagIds: [],
          sourceIds: [],
          blocks: [],
        });
        await legacy.query(
          "UPDATE cms_articles SET published_revision_id=current_revision_id,published_at='2021-01-02T00:00:00Z' WHERE id=$1",
          [id],
        );
        await legacy.query(
          "INSERT INTO editorial_publications(article_id,revision_id,actor_id,settings_id,operation_day,published_at) SELECT id,current_revision_id,$2,(SELECT settings_id FROM editorial_ops_control),'2020-01-02','2020-01-02T00:00:00Z' FROM cms_articles WHERE id=$1",
          [id, actor.id],
        );
        await legacy.query(
          readFileSync(new URL("../database/migrations/0013_seo.sql", import.meta.url), "utf8"),
        );
        assert.equal(
          (
            await legacy.query("SELECT first_published_at FROM cms_articles WHERE id=$1", [id])
          ).rows[0].first_published_at.toISOString(),
          "2020-01-02T00:00:00.000Z",
        );
      } finally {
        await legacy.end();
        await control.query(`DROP SCHEMA ${legacySchema} CASCADE`);
      }
    },
  );
  const fx = await seoFixture(db, admin, writer),
    id = await fx.create("seo-principal", {
      seo: {
        title: "Título SEO aprobado",
        description: "Descripción SEO publicada",
        socialMediaId: fx.media.id,
      },
    });
  await fx.publish(id);
  await t.test(
    "approved metadata, actual dates, image rights and breadcrumbs are projected",
    async () => {
      const result = await publicArticleBySlug("seo-principal", db);
      assert.equal(result.status, "found");
      if (result.status !== "found") throw new Error("Missing publication");
      const head = articleHead(result.article, context);
      assert.equal(head.links[0]!.href, context.siteUrl + "/articulos/seo-principal");
      assert.equal(head.meta[0]!.title, "Título SEO aprobado | Zona de Autos");
      const graph = JSON.parse(head.scripts[0]!.children)["@graph"];
      assert.equal(
        graph.find((g: Record<string, unknown>) => g["@type"] === "NewsArticle").datePublished,
        result.article.publishedAt,
      );
      assert.equal(result.article.cover!.width, 1600);
      assert.equal(result.article.cover!.responsiveVariants!.length, 2);
      const xml = await (await request("/sitemaps/articles-1.xml")).text();
      assert.ok(xml.includes("/articulos/seo-principal</loc>"));
      assert.ok(xml.includes(`<lastmod>${result.article.modifiedAt}</lastmod>`));
    },
  );
  await t.test("social images remain subject to actual rights and QA approval", async () => {
    await cms.addReference(db, admin, "media", {
      url: "https://media.example.test/unverified.png",
      alt: "Fixture sin licencia comprobada",
      license: "Pendiente",
      attribution: "Fixture",
      mimeType: "image/png",
    });
    const media = (await cms.references(db, admin)).media.find((m) =>
      m.url.includes("unverified.png"),
    )!;
    const bad = await fx.create("seo-media-blocked", { seo: { socialMediaId: media.id } });
    let a = await cms.articleDetail(db, admin, bad);
    await cms.transition(db, writer, bad, a.lock_version, "requires_verification");
    const { runQuality } = await import("../src/features/quality/service.server.ts");
    a = await cms.articleDetail(db, admin, bad);
    const report = await runQuality(db, admin, bad, { version: a.lock_version });
    assert.ok(
      report.result.findings.some(
        (f) => f.code === "MEDIA_RIGHTS_MISSING" && f.severity === "error",
      ),
    );
    await assert.rejects(cms.transition(db, admin, bad, a.lock_version, "approved"), {
      code: "QUALITY_ERRORS",
    });
  });
  await t.test("canonical normalization avoids query, pagination and host duplicates", async () => {
    const query = await request("/articulos/?page=01&utm_source=fixture");
    assert.equal(query.status, 301);
    assert.equal(query.headers.get("location"), "/articulos");
    const page = await request("/secciones/noticias?page=02&fbclid=fixture");
    assert.equal(page.headers.get("location"), "/secciones/noticias?page=2");
    const alias = (await handleSeoRequest(
      new Request("https://alias.example.test/articulos/?page=2"),
      db,
      context,
    ))!;
    assert.equal(alias.headers.get("location"), context.siteUrl + "/articulos?page=2");
    assert.equal(
      await handleSeoRequest(new Request(context.siteUrl + "/api/cms?token=fixture"), db, context),
      null,
    );
  });
  let firstDate = "";
  await t.test("draft SEO never leaks and exclusion only takes effect on publication", async () => {
    let a = await cms.articleDetail(db, admin, id);
    const current = await publicArticleBySlug("seo-principal", db);
    if (current.status !== "found") throw new Error("Missing publication");
    firstDate = current.article.publishedAt;
    await cms.saveArticle(db, admin, id, a.lock_version, {
      ...a.revision.document,
      seo: {
        title: "PRIVATE_SEO_DRAFT",
        description: "PRIVATE_DESCRIPTION",
        excludeFromIndex: true,
      },
    });
    const before = await publicArticleBySlug("seo-principal", db);
    assert.equal(before.status, "found");
    if (before.status === "found") assert.equal(before.article.seo!.title, "Título SEO aprobado");
    assert.ok((await (await request("/sitemaps/articles-1.xml")).text()).includes("seo-principal"));
    await fx.publish(id, editor);
    const after = await publicArticleBySlug("seo-principal", db);
    if (after.status !== "found") throw new Error("Missing public exclusion");
    assert.equal(after.article.indexable, false);
    assert.equal(after.article.publishedAt, firstDate);
    assert.ok(
      !(await (await request("/sitemaps/articles-1.xml")).text()).includes("seo-principal"),
    );
  });
  await t.test(
    "updating and renaming preserves first publication and reserves a single public URL",
    async () => {
      const a = await cms.articleDetail(db, admin, id);
      await cms.saveArticle(db, admin, id, a.lock_version, {
        ...a.revision.document,
        slug: "seo-actualizado",
        seo: { title: "Título SEO actualizado", excludeFromIndex: false },
        updateNote: "Se corrigió el contexto de esta prueba aislada.",
      });
      await fx.publish(id, editor);
      assert.deepEqual(await publicArticleBySlug("seo-principal", db), {
        status: "redirect",
        slug: "seo-actualizado",
      });
      const current = await publicArticleBySlug("seo-actualizado", db);
      if (current.status !== "found") throw new Error("Missing updated article");
      assert.equal(current.article.publishedAt, firstDate);
      assert.ok(Date.parse(current.article.modifiedAt!) >= Date.parse(firstDate));
      assert.ok(current.article.updateNote!.includes("corrigió"));
      const xml = await (await request("/sitemaps/articles-1.xml")).text();
      assert.ok(xml.includes("seo-actualizado"));
      assert.ok(!xml.includes("seo-principal"));
      await db.query(
        "UPDATE cms_articles SET first_published_at=now()+interval '1 day' WHERE id=$1",
        [id],
      );
      assert.equal(
        (
          await db.query("SELECT first_published_at FROM cms_articles WHERE id=$1", [id])
        ).rows[0].first_published_at.toISOString(),
        firstDate,
      );
    },
  );
  const vf = await vehicleFixture(db, admin, writer);
  for (const e of [vf.brand, vf.model, vf.generation, vf.variant]) await vf.publish(e.id);
  await t.test(
    "vehicle sitemap uses semantic paths and never UUID aliases or unsupported offers",
    async () => {
      const v = await publicVehicleById(vf.variant.id, db);
      if (v.status !== "found") throw new Error("Missing vehicle");
      assert.ok(v.vehicle.path!.includes("fixture-marca-fixture-modelo"));
      const head = vehicleHead(v.vehicle, v.children.length, v.media, context);
      assert.equal(head.links[0]!.href, context.siteUrl + v.vehicle.path);
      assert.ok(!head.scripts[0]!.children.includes('"offers"'));
      const xml = await (await request("/sitemaps/vehicles-1.xml")).text();
      assert.ok(xml.includes(v.vehicle.path!));
      assert.ok(!xml.includes(`/vehiculos/${vf.variant.id}</loc>`));
    },
  );
  await t.test(
    "related articles prioritize explicit shared vehicles over a newer category neighbor",
    async () => {
      let a = await cms.articleDetail(db, admin, id);
      await cms.saveArticle(db, admin, id, a.lock_version, {
        ...a.revision.document,
        vehicleIds: [vf.variant.id],
      });
      await fx.publish(id, editor);
      const tech = fx.refs.terms.find((t) => t.slug === "tecnologia")!;
      const linked = await fx.create("seo-entidad", {
        categoryId: tech.id,
        vehicleIds: [vf.variant.id],
      });
      const neighbor = await fx.create("seo-vecino");
      await fx.publish(linked);
      await fx.publish(neighbor);
      const result = await publicArticleBySlug("seo-actualizado", db);
      if (result.status !== "found") throw new Error("Missing article");
      assert.equal(result.related[0]!.id, linked);
      const vehicle = await publicVehicleById(vf.variant.id, db);
      assert.equal(vehicle.status, "found");
      if (vehicle.status === "found")
        assert.equal(result.article.vehicles![0]!.path, vehicle.vehicle.path);
      assert.ok(result.related.every((a) => !a.blocks.length && !a.media.length));
    },
  );
  await t.test(
    "listing/homepage summaries omit full article bodies without changing the detail",
    async () => {
      const listing = await publicListing(null, 1, db),
        home = await publicHomepage(db);
      assert.ok(listing.articles.every((a) => a.blocks.length === 0));
      assert.ok(home.sections.flatMap((s) => s.articles).every((a) => a.blocks.length === 0));
      const detail = await publicArticleBySlug("seo-actualizado", db);
      assert.equal(detail.status, "found");
      if (detail.status === "found") assert.ok(detail.article.blocks.length > 0);
    },
  );
  await t.test(
    "fresh XML is revalidated before ETag 304 and source withdrawal removes URLs",
    async () => {
      const first = await request("/sitemaps/articles-1.xml"),
        etag = first.headers.get("etag")!;
      assert.equal(
        (await request("/sitemaps/articles-1.xml", { "if-none-match": etag })).status,
        304,
      );
      await cms.verifySource(db, admin, fx.source.id, false);
      const removed = await request("/sitemaps/articles-1.xml", { "if-none-match": etag });
      assert.equal(removed.status, 200);
      assert.ok(!(await removed.text()).includes("seo-actualizado"));
      assert.equal((await publicArticleBySlug("seo-actualizado", db)).status, "not_found");
      const s = (await vehicleBoard(db, admin)).sources.find((s) => s.id === vf.source.id)!;
      await saveVehicleSource(db, admin, {
        id: s.id,
        version: s.lock_version,
        data: { ...vf.sourceData, authorized: false },
        reason: "Revocar fuente de prueba y verificar sitemap dinámico",
      });
      assert.ok(
        !(await (await request("/sitemaps/vehicles-1.xml")).text()).includes(vf.variant.id),
      );
    },
  );
  await t.test("unavailable database returns 503, never a cached successful sitemap", async () => {
    const broken = {
      query: async () => {
        throw new Error("Fixture database outage");
      },
    } as unknown as pg.Pool;
    const failed = (await handleSeoRequest(
      new Request(context.siteUrl + "/sitemap.xml"),
      broken,
      context,
    ))!;
    assert.equal(failed.status, 503);
    assert.equal(failed.headers.get("cache-control"), "no-store");
    assert.equal(failed.headers.get("retry-after"), "60");
  });
  await t.test("responsive media validation cannot manufacture an unsafe derivative", async () => {
    await assert.rejects(
      cms.addReference(db, admin, "media", {
        url: "https://media.example.test/original.png",
        alt: "Prueba",
        license: "Fixture autorizada",
        attribution: "Fixture",
        mimeType: "image/png",
        width: 100,
        height: 100,
        responsiveVariants: [
          {
            url: "https://u:p@media.example.test/private.png",
            width: 50,
            height: 50,
            mimeType: "image/png",
          },
        ],
      }),
    );
  });
});
