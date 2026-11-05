import { approveQualityFixture } from "./helpers/quality-fixture.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import {
  publicHomepage,
  publicArticleBySlug,
  publicListing,
} from "../src/features/magazine/public.server.ts";
import {
  homepageAdmin,
  saveHomepageModule,
} from "../src/features/magazine/homepage-admin.server.ts";
import {
  articleFormats,
  type Actor,
  type ArticleDocument,
  type ArticleFormat,
} from "../src/features/cms/model.ts";
const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error("An isolated CMS_TEST_DATABASE_URL ending in _test is required");
const schema = `magazine_test_${randomBytes(8).toString("hex")}`;
const connection = new URL(url);
connection.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: url });
const db = new pg.Pool({ connectionString: connection.href });
const password = randomBytes(24).toString("hex");
await test("Magazine reads approved publication snapshots and persistent CMS module settings", async (t) => {
  await control.query(`CREATE SCHEMA ${schema}`);
  t.after(async () => {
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
  await bootstrap(db, "admin@example.test", "Fixture administrator", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "reviewer@example.test",
    name: "Fixture reviewer",
    password,
    role: "editor",
  });
  const reviewer = (await login(db, "reviewer@example.test", password)).actor;
  await cms.addReference(db, writer, "source", {
    title: "FIXTURE authorized source",
    url: "https://example.com/fixture",
    license: "Test fixture only",
    verified: false,
  });
  let refs = await cms.references(db, writer);
  const source = refs.sources[0]!;
  await cms.verifySource(db, reviewer, source.id, true);
  const author = refs.authors.find((author) => author.user_id === writer.id)!;
  const category = refs.terms.find((term) => term.slug === "noticias")!;
  const ids = {} as Record<ArticleFormat, string>;
  const document = (format: ArticleFormat, slug: string): ArticleDocument => ({
    title: `FIXTURE ${format}`,
    slug,
    excerpt: "Synthetic fixture in an isolated test schema, never production.",
    authorId: author.id,
    categoryId: category.id,
    tagIds: [],
    sourceIds: [source.id],
    format,
    blocks:
      format === "ranking"
        ? [{ type: "ranking", items: [{ title: "Fixture entry", text: "Fixture rationale" }] }]
        : format === "guia"
          ? [{ type: "step", title: "Fixture step", text: "Fixture instructions" }]
          : format === "entrevista"
            ? [{ type: "qa", question: "Fixture question?", answer: "Fixture answer" }]
            : format === "comparativa"
              ? [
                  {
                    type: "comparison",
                    caption: "Fixture comparison",
                    columns: ["Criterion", "Fixture A", "Fixture B"],
                    rows: [["One", "Value A", "Value B"]],
                  },
                ]
              : [{ type: "paragraph", text: "Synthetic fixture text." }],
    ...(format === "ranking"
      ? {
          rankingMethodology: {
            criteria: "Original fixture criteria, not a commercial evaluation",
            scope: "Isolated synthetic entries exclusively for testing",
            asOf: "2026-01-01",
            limitations: "No real vehicles or representative conclusions",
          },
        }
      : {}),
    ...(format === "analisis" ? { keyPoints: ["Fixture key point"] } : {}),
    ...(format === "patrocinado"
      ? { sponsor: { name: "Fixture sponsor", url: "https://example.com/sponsor" } }
      : {}),
  });
  const approveAndPublish = async (id: string, actor: Actor = reviewer) => {
    let article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "requires_verification");
    article = await cms.articleDetail(db, actor, id);
    await approveQualityFixture(db, actor, id);
    article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "approved");
    article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "published");
  };
  await t.test(
    "empty database exposes no fabricated news and all default empty modules",
    async () => {
      const home = await publicHomepage(db);
      assert.equal(home.status, "ready");
      assert.equal(home.sections.length, 10);
      assert.ok(home.sections.every((section) => section.articles.length === 0));
    },
  );
  await t.test(
    "all eight formats can be reviewed and published; drafts are never public",
    async () => {
      const hidden = await cms.createArticle(db, writer, {
        ...document("noticia", "private-draft"),
        title: "PRIVATE_DRAFT_NEVER_PUBLIC",
      });
      assert.ok(hidden);
      assert.equal((await publicArticleBySlug("private-draft", db)).status, "not_found");
      for (const format of articleFormats) {
        const id = await cms.createArticle(db, writer, document(format, `fixture-${format}`));
        ids[format] = id;
        await approveAndPublish(id);
        const result = await publicArticleBySlug(`fixture-${format}`, db);
        assert.equal(result.status, "found");
        if (result.status === "found") assert.equal(result.article.format, format);
      }
      const listing = await publicListing(null, 1, db);
      assert.equal(listing.articles.length, 8);
      assert.ok(!JSON.stringify(listing).includes("PRIVATE_DRAFT_NEVER_PUBLIC"));
    },
  );
  await t.test("automatic sections use the published category, not draft metadata", async () => {
    for (const [slug, moduleId] of [
      ["nuevos-modelos", "launches"],
      ["tecnologia", "technology"],
      ["cultura", "stories"],
    ] as const) {
      const cat = refs.terms.find((term) => term.slug === slug)!;
      const id = await cms.createArticle(db, writer, {
        ...document("noticia", `category-fixture-${slug}`),
        categoryId: cat.id,
      });
      await approveAndPublish(id);
      const home = await publicHomepage(db);
      assert.ok(
        home.sections
          .find((section) => section.module.id === moduleId)
          ?.articles.some((article) => article.id === id),
      );
    }
  });
  await t.test(
    "sponsored and specialized formats require their disclosure and structured content",
    async () => {
      const missingSponsor = { ...document("patrocinado", "missing-sponsor") };
      delete missingSponsor.sponsor;
      const id = await cms.createArticle(db, writer, missingSponsor);
      let article = await cms.articleDetail(db, reviewer, id);
      await cms.transition(db, reviewer, id, article.lock_version, "requires_verification");
      article = await cms.articleDetail(db, reviewer, id);
      await assert.rejects(cms.transition(db, reviewer, id, article.lock_version, "approved"), {
        code: "VERIFICATION_REQUIRED",
      });
      const missingTable = await cms.createArticle(db, writer, {
        ...document("comparativa", "missing-table"),
        blocks: [{ type: "paragraph", text: "No table" }],
      });
      article = await cms.articleDetail(db, reviewer, missingTable);
      await cms.transition(
        db,
        reviewer,
        missingTable,
        article.lock_version,
        "requires_verification",
      );
      article = await cms.articleDetail(db, reviewer, missingTable);
      await assert.rejects(
        cms.transition(db, reviewer, missingTable, article.lock_version, "approved"),
        { code: "VERIFICATION_REQUIRED" },
      );
    },
  );
  await t.test(
    "homepage selection persists, rejects writers and rejects unpublished articles",
    async () => {
      const settings = await homepageAdmin(db, reviewer);
      const hero = settings.modules.find((module) => module.id === "hero")!;
      const input = {
        title: "FIXTURE editorial hero",
        description: "Fixture configuration",
        enabled: true,
        position: 0,
        mode: "manual",
        articleIds: [ids.noticia],
        version: hero.lock_version,
      };
      await assert.rejects(saveHomepageModule(db, writer, "hero", input), { code: "FORBIDDEN" });
      await assert.rejects(homepageAdmin(db, writer), { code: "FORBIDDEN" });
      const privateId = (await cms.listArticles(db, writer)).find(
        (article) => article.title === "PRIVATE_DRAFT_NEVER_PUBLIC",
      )!.id;
      await assert.rejects(
        saveHomepageModule(db, reviewer, "hero", { ...input, articleIds: [privateId] }),
        { code: "VALIDATION" },
      );
      await saveHomepageModule(db, reviewer, "hero", input);
      await assert.rejects(saveHomepageModule(db, reviewer, "hero", input), { code: "CONFLICT" });
      const selection = settings.modules.find((module) => module.id === "selection")!;
      await saveHomepageModule(db, reviewer, "selection", {
        title: selection.title,
        description: selection.description,
        enabled: true,
        position: selection.position,
        mode: "manual",
        articleIds: [ids.guia, ids.patrocinado],
        version: selection.lock_version,
      });
      const reopened = new pg.Pool({ connectionString: connection.href });
      try {
        const home = await publicHomepage(reopened);
        assert.equal(
          home.sections.find((section) => section.module.id === "hero")?.articles[0]?.id,
          ids.noticia,
        );
        assert.deepEqual(
          home.sections
            .find((section) => section.module.id === "selection")
            ?.articles.map((article) => article.id),
          [ids.guia, ids.patrocinado],
        );
      } finally {
        await reopened.end();
      }
    },
  );
  await t.test(
    "public readers preserve the last published revision and never leak CMS/session data",
    async () => {
      const before = await cms.articleDetail(db, writer, ids.noticia);
      await cms.saveArticle(db, reviewer, ids.noticia, before.lock_version, {
        ...before.revision.document,
        title: "PRIVATE_REVISION_NEVER_PUBLIC",
        slug: "private-new-slug",
      });
      const result = await publicArticleBySlug("fixture-noticia", db);
      assert.equal(result.status, "found");
      const json = JSON.stringify(result);
      for (const field of [
        "PRIVATE_REVISION_NEVER_PUBLIC",
        "owner_id",
        "password_hash",
        "token_hash",
        "history",
        "approved_revision_id",
      ])
        assert.ok(!json.includes(field), field);
      assert.equal((await publicArticleBySlug("private-new-slug", db)).status, "not_found");
      const home = await publicHomepage(db);
      assert.equal(
        home.sections.find((section) => section.module.id === "hero")?.articles[0]?.title,
        "FIXTURE noticia",
      );
    },
  );
  await t.test(
    "published slug changes keep a real redirect and cannot be stolen by another article",
    async () => {
      await approveAndPublish(ids.noticia, admin);
      assert.deepEqual(await publicArticleBySlug("fixture-noticia", db), {
        status: "redirect",
        slug: "private-new-slug",
      });
      assert.equal((await publicArticleBySlug("private-new-slug", db)).status, "found");
      const collision = await cms.createArticle(db, writer, document("noticia", "fixture-noticia"));
      let article = await cms.articleDetail(db, reviewer, collision);
      await cms.transition(db, reviewer, collision, article.lock_version, "requires_verification");
      article = await cms.articleDetail(db, reviewer, collision);
      await approveQualityFixture(db, reviewer, collision);
      article = await cms.articleDetail(db, reviewer, collision);
      await cms.transition(db, reviewer, collision, article.lock_version, "approved");
      article = await cms.articleDetail(db, reviewer, collision);
      await assert.rejects(
        cms.transition(db, reviewer, collision, article.lock_version, "published"),
        { code: "23505" },
      );
    },
  );
  await t.test(
    "video module uses registered captioned videos; images cannot masquerade as videos",
    async () => {
      await cms.addReference(db, writer, "media", {
        url: "https://example.com/fixture.mp4",
        alt: "Fixture captioned video",
        license: "Fixture only",
        attribution: "Fixture author",
        mimeType: "video/mp4",
        captionsUrl: "https://example.com/fixture.vtt",
      });
      await cms.addReference(db, writer, "media", {
        url: "https://example.com/fixture.jpg",
        alt: "Fixture image",
        license: "Fixture only",
        attribution: "Fixture author",
        mimeType: "image/jpeg",
      });
      refs = await cms.references(db, writer);
      const video = refs.media.find((media) => media.mime_type === "video/mp4")!;
      const image = refs.media.find((media) => media.mime_type === "image/jpeg")!;
      await assert.rejects(
        cms.createArticle(db, writer, {
          ...document("noticia", "wrong-video-kind"),
          blocks: [{ type: "video", mediaId: image.id }],
        }),
        { code: "VALIDATION" },
      );
      const videoId = await cms.createArticle(db, writer, {
        ...document("noticia", "video-fixture"),
        coverMediaId: image.id,
        blocks: [{ type: "video", mediaId: video.id }],
      });
      await approveAndPublish(videoId);
      const home = await publicHomepage(db);
      const published = home.sections.find((section) => section.module.id === "videos")
        ?.articles[0];
      assert.equal(published?.id, videoId);
      assert.equal(
        published?.media.find((media) => media.id === video.id)?.captionsUrl,
        "https://example.com/fixture.vtt",
      );
      assert.equal(published?.cover?.id, image.id);
    },
  );
  await t.test(
    "public listings paginate actual publications and return real category availability",
    async () => {
      for (let index = 0; index < 17; index++) {
        const id = await cms.createArticle(
          db,
          writer,
          document("noticia", `pagination-fixture-${index}`),
        );
        await approveAndPublish(id);
      }
      const first = await publicListing("noticias", 1, db);
      const second = await publicListing("noticias", 2, db);
      assert.equal(first.articles.length, 24);
      assert.equal(first.hasMore, true);
      assert.ok(second.articles.length > 0);
      assert.equal(second.hasMore, false);
      assert.ok(
        !second.articles.some((article) =>
          first.articles.some((firstArticle) => firstArticle.id === article.id),
        ),
      );
      assert.equal((await publicListing("nonexistent-category", 1, db)).found, false);
    },
  );
  await t.test(
    "disabling modules, withdrawing sources and archiving removes public content",
    async () => {
      const module = (await homepageAdmin(db, reviewer)).modules.find(
        (module) => module.id === "technology",
      )!;
      await saveHomepageModule(db, reviewer, "technology", {
        title: module.title,
        description: module.description,
        enabled: false,
        position: module.position,
        mode: module.mode,
        articleIds: [],
        version: module.lock_version,
      });
      assert.ok(
        !(await publicHomepage(db)).sections.some((section) => section.module.id === "technology"),
      );
      await cms.verifySource(db, reviewer, source.id, false);
      assert.ok(
        (await publicHomepage(db)).sections.every((section) => section.articles.length === 0),
      );
      assert.equal((await publicArticleBySlug("fixture-guia", db)).status, "not_found");
      await cms.verifySource(db, reviewer, source.id, true);
      const article = await cms.articleDetail(db, reviewer, ids.noticia);
      await cms.transition(db, reviewer, ids.noticia, article.lock_version, "archived");
      assert.equal((await publicArticleBySlug("fixture-noticia", db)).status, "not_found");
      assert.equal((await publicArticleBySlug("private-new-slug", db)).status, "not_found");
      assert.equal(
        (await publicHomepage(db)).sections.find((section) => section.module.id === "hero")
          ?.articles.length,
        0,
      );
      assert.ok(
        (await db.query("SELECT id FROM cms_audit WHERE action='homepage_updated'")).rowCount! >= 3,
      );
    },
  );
});
