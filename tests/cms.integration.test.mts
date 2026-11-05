import { approveQualityFixture } from "./helpers/quality-fixture.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login, actorForSession } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import type { Actor, ArticleDocument, Role } from "../src/features/cms/model.ts";

const url = process.env["CMS_TEST_DATABASE_URL"];
if (!url) throw new Error("CMS_TEST_DATABASE_URL is required; no zero-test success");
if (!new URL(url).pathname.endsWith("_test"))
  throw new Error("Use an isolated database whose name ends in _test");
const schema = `cms_test_${randomBytes(8).toString("hex")}`;
const control = new pg.Pool({ connectionString: url });
const databaseUrl = new URL(url);
databaseUrl.searchParams.set("options", `-c search_path=${schema}`);
const db = new pg.Pool({ connectionString: databaseUrl.href });
const password = randomBytes(24).toString("hex");
const actors = {} as Record<Role, Actor>;
const sessions = {} as Record<Role, string>;
const roles = ["superadministrador", "administrador", "editor", "redactor", "colaborador"] as const;
const origin = "http://localhost";
let articleId = "";
let base: ArticleDocument;

await test("CMS with real PostgreSQL persistence, sessions and permissions", async (t) => {
  await control.query(`CREATE SCHEMA ${schema}`);
  t.after(async () => {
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
  await bootstrap(db, "super@example.test", "Super local de prueba", password);
  for (const role of roles) {
    if (role !== "superadministrador")
      await cms.createUser(db, actors.superadministrador, {
        email: `${role}@example.test`,
        name: `Prueba ${role}`,
        password,
        role,
      });
    const session = await login(
      db,
      role === "superadministrador" ? "super@example.test" : `${role}@example.test`,
      password,
    );
    sessions[role] = session.token;
    actors[role] = await actorForSession(db, session.token);
  }
  const refs = await cms.references(db, actors.redactor);
  base = {
    title: "Documento de prueba aislado",
    slug: "prueba-editorial",
    excerpt: "Resumen de verificación local, no contenido editorial real.",
    authorId: refs.authors.find((a) => a.user_id === actors.redactor.id)!.id,
    categoryId: refs.terms.find((term) => term.kind === "category")!.id,
    tagIds: [],
    sourceIds: [],
    blocks: [{ type: "paragraph", text: "Texto seguro para probar persistencia." }],
  };
  await cms.addReference(db, actors.redactor, "source", {
    title: "Fuente sintética de prueba",
    url: "https://example.com/fuente",
    license: "Fixture, no redistribuible",
    verified: false,
  });
  const source = (await cms.references(db, actors.editor)).sources[0]!;
  base.sourceIds = [source.id];
  await t.test(
    "collaborator cannot manage reference registries or another author profile",
    async () => {
      await assert.rejects(
        cms.addReference(db, actors.colaborador, "source", {
          title: "No autorizado",
          url: "https://example.com",
          license: "Fixture",
          verified: false,
        }),
        { code: "FORBIDDEN" },
      );
      await assert.rejects(
        cms.updateAuthor(db, actors.colaborador, base.authorId, "No autorizado", ""),
        { code: "FORBIDDEN" },
      );
    },
  );
  await t.test("creates draft and rejects draft access by another writer", async () => {
    articleId = await cms.createArticle(db, actors.redactor, base);
    assert.equal(
      (await cms.articleDetail(db, actors.redactor, articleId)).revision.document.title,
      base.title,
    );
    await assert.rejects(cms.articleDetail(db, actors.colaborador, articleId), {
      code: "FORBIDDEN",
    });
    assert.equal((await cms.listArticles(db, actors.colaborador)).length, 0);
  });
  await t.test(
    "persists versions across independent database connections and detects conflicts",
    async () => {
      const article = await cms.articleDetail(db, actors.redactor, articleId);
      const results = await Promise.allSettled([
        cms.saveArticle(db, actors.redactor, articleId, article.lock_version, {
          ...base,
          title: "Revisión persistida",
        }),
        cms.saveArticle(db, actors.redactor, articleId, article.lock_version, {
          ...base,
          title: "Edición concurrente",
        }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const reopened = new pg.Pool({ connectionString: databaseUrl.href });
      try {
        const persisted = await cms.articleDetail(reopened, actors.redactor, articleId);
        assert.equal(persisted.history.length, 2);
        assert.equal(persisted.history.at(-1)?.document.title, base.title);
      } finally {
        await reopened.end();
      }
    },
  );
  await t.test("denies forged role, unverified source and writer publication", async () => {
    let article = await cms.articleDetail(db, actors.redactor, articleId);
    await cms.transition(
      db,
      actors.redactor,
      articleId,
      article.lock_version,
      "requires_verification",
    );
    article = await cms.articleDetail(db, actors.redactor, articleId);
    await assert.rejects(
      cms.transition(
        db,
        { ...actors.redactor, role: "superadministrador" },
        articleId,
        article.lock_version,
        "approved",
      ),
      { code: "FORBIDDEN" },
    );
    await assert.rejects(
      cms.transition(db, actors.editor, articleId, article.lock_version, "approved"),
      { code: "VERIFICATION_REQUIRED" },
    );
    await assert.rejects(cms.verifySource(db, actors.colaborador, source.id, true), {
      code: "FORBIDDEN",
    });
    await cms.verifySource(db, actors.editor, source.id, true);
  });
  await t.test(
    "requires independent approval and publishes the exact approved revision",
    async () => {
      let article = await cms.articleDetail(db, actors.editor, articleId);
      await cms.transition(db, actors.editor, articleId, article.lock_version, "draft");
      article = await cms.articleDetail(db, actors.editor, articleId);
      await cms.saveArticle(
        db,
        actors.editor,
        articleId,
        article.lock_version,
        article.revision.document,
      );
      article = await cms.articleDetail(db, actors.editor, articleId);
      await cms.transition(
        db,
        actors.editor,
        articleId,
        article.lock_version,
        "requires_verification",
      );
      article = await cms.articleDetail(db, actors.editor, articleId);
      await assert.rejects(
        cms.transition(db, actors.editor, articleId, article.lock_version, "approved"),
        { code: "INDEPENDENT_REVIEW" },
      );
      await approveQualityFixture(db, actors.administrador, articleId);
      article = await cms.articleDetail(db, actors.administrador, articleId);
      await cms.transition(db, actors.administrador, articleId, article.lock_version, "approved");
      article = await cms.articleDetail(db, actors.administrador, articleId);
      const approved = article.approved_revision_id;
      await cms.transition(db, actors.administrador, articleId, article.lock_version, "published");
      article = await cms.articleDetail(db, actors.editor, articleId);
      assert.equal(article.published_revision_id, approved);
      assert.equal(article.state, "published");
    },
  );
  await t.test(
    "editing a publication preserves public revision and invalidates approval",
    async () => {
      const original = await cms.articleDetail(db, actors.editor, articleId);
      await cms.saveArticle(db, actors.editor, articleId, original.lock_version, {
        ...original.revision.document,
        title: "Edición pendiente",
      });
      const updated = await cms.articleDetail(db, actors.editor, articleId);
      assert.equal(updated.state, "draft");
      assert.equal(updated.approved_revision_id, null);
      assert.equal(updated.published_revision_id, original.published_revision_id);
      await assert.rejects(
        cms.transition(db, actors.editor, articleId, updated.lock_version, "published"),
        { code: "INVALID_TRANSITION" },
      );
    },
  );
  await t.test(
    "schedules only approved revisions; worker publishes due once and archive removes public pointer",
    async () => {
      let article = await cms.articleDetail(db, actors.editor, articleId);
      await cms.transition(
        db,
        actors.editor,
        articleId,
        article.lock_version,
        "requires_verification",
      );
      article = await cms.articleDetail(db, actors.administrador, articleId);
      await approveQualityFixture(db, actors.administrador, articleId);
      article = await cms.articleDetail(db, actors.administrador, articleId);
      await cms.transition(db, actors.administrador, articleId, article.lock_version, "approved");
      article = await cms.articleDetail(db, actors.administrador, articleId);
      await assert.rejects(
        cms.transition(
          db,
          actors.administrador,
          articleId,
          article.lock_version,
          "scheduled",
          "2000-01-01T00:00:00Z",
        ),
        { code: "VALIDATION" },
      );
      await cms.transition(
        db,
        actors.administrador,
        articleId,
        article.lock_version,
        "scheduled",
        new Date(Date.now() + 60000).toISOString(),
      );
      assert.equal(await cms.runDuePublications(db), 0);
      await db.query("UPDATE cms_articles SET scheduled_at=now()-interval '1 minute' WHERE id=$1", [
        articleId,
      ]);
      assert.equal(await cms.runDuePublications(db), 1);
      assert.equal(await cms.runDuePublications(db), 0);
      article = await cms.articleDetail(db, actors.editor, articleId);
      await cms.transition(db, actors.editor, articleId, article.lock_version, "archived");
      article = await cms.articleDetail(db, actors.editor, articleId);
      assert.equal(article.published_revision_id, null);
      assert.equal(article.state, "archived");
    },
  );
  await t.test("scheduled worker rechecks account activation and source verification", async () => {
    const scheduledId = await cms.createArticle(db, actors.redactor, {
      ...base,
      slug: "scheduled-with-revalidation",
    });
    let pending = await cms.articleDetail(db, actors.redactor, scheduledId);
    await cms.transition(
      db,
      actors.redactor,
      scheduledId,
      pending.lock_version,
      "requires_verification",
    );
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    await approveQualityFixture(db, actors.editor, scheduledId);
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    await cms.transition(db, actors.editor, scheduledId, pending.lock_version, "approved");
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    await cms.transition(
      db,
      actors.editor,
      scheduledId,
      pending.lock_version,
      "scheduled",
      new Date(Date.now() + 60000).toISOString(),
    );
    await db.query("UPDATE cms_articles SET scheduled_at=now()-interval '1 minute' WHERE id=$1", [
      scheduledId,
    ]);
    await cms.updateUser(db, actors.superadministrador, actors.editor.id, "editor", false);
    assert.equal(await cms.runDuePublications(db), 0);
    await cms.updateUser(db, actors.superadministrador, actors.editor.id, "editor", true);
    await cms.verifySource(db, actors.editor, source.id, false);
    assert.equal(await cms.runDuePublications(db), 0);
    await cms.verifySource(db, actors.editor, source.id, true);
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    assert.equal(pending.state, "requires_verification");
    await approveQualityFixture(db, actors.editor, scheduledId);
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    await cms.transition(db, actors.editor, scheduledId, pending.lock_version, "approved");
    pending = await cms.articleDetail(db, actors.editor, scheduledId);
    await cms.transition(
      db,
      actors.editor,
      scheduledId,
      pending.lock_version,
      "scheduled",
      new Date(Date.now() + 60000).toISOString(),
    );
    await db.query("UPDATE cms_articles SET scheduled_at=now()-interval '1 minute' WHERE id=$1", [
      scheduledId,
    ]);
    assert.equal(await cms.runDuePublications(db), 1);
  });
  await t.test("database forbids rewriting revision history and audit", async () => {
    const article = await cms.articleDetail(db, actors.editor, articleId);
    assert.ok(article.audit.some((e) => e.action === "state_published"));
    assert.ok(article.audit.some((e) => e.action === "scheduled_published"));
    await assert.rejects(
      db.query("UPDATE cms_revisions SET document='{}' WHERE id=$1", [article.revision.id]),
      /immutable/,
    );
    await assert.rejects(
      db.query("DELETE FROM cms_audit WHERE article_id=$1", [articleId]),
      /immutable/,
    );
  });
  await t.test("prevents privilege escalation and protects last superadministrator", async () => {
    await assert.rejects(
      cms.createUser(db, actors.administrador, {
        email: "escalation@example.test",
        name: "No autorizado",
        password,
        role: "superadministrador",
      }),
      { code: "FORBIDDEN" },
    );
    await assert.rejects(
      cms.updateUser(db, actors.administrador, actors.superadministrador.id, "colaborador", false),
      { code: "FORBIDDEN" },
    );
    await assert.rejects(
      cms.updateUser(
        db,
        actors.superadministrador,
        actors.superadministrador.id,
        "colaborador",
        false,
      ),
      { code: "LAST_ADMIN" },
    );
  });
  await t.test(
    "locks repeated invalid login attempts and revokes sessions on role changes",
    async () => {
      for (let i = 0; i < 5; i++)
        await assert.rejects(login(db, "colaborador@example.test", "not-a-real-password"), {
          code: "INVALID_CREDENTIALS",
        });
      await assert.rejects(login(db, "colaborador@example.test", password), {
        code: "INVALID_CREDENTIALS",
      });
      await cms.updateUser(db, actors.superadministrador, actors.colaborador.id, "redactor", true);
      await assert.rejects(actorForSession(db, sessions.colaborador), { code: "UNAUTHENTICATED" });
    },
  );
  await t.test("expired sessions cannot access the CMS", async () => {
    const session = await login(db, "redactor@example.test", password);
    await db.query(
      "UPDATE cms_sessions SET expires_at=now()-interval '1 minute' WHERE user_id=$1",
      [actors.redactor.id],
    );
    await assert.rejects(actorForSession(db, session.token), { code: "UNAUTHENTICATED" });
  });
  await t.test(
    "HTTP enforces authentication, CSRF, validation and no-cache against real sessions",
    async () => {
      process.env["CMS_DATABASE_URL"] = databaseUrl.href;
      process.env["APP_ENV"] = "development";
      const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
      const request = async (path: string, options: RequestInit = {}) =>
        (await handleCmsRequest(new Request(`${origin}/api/cms${path}`, options)))!;
      assert.equal((await request("/articles")).status, 401);
      assert.equal(
        (
          await request("/login", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
            body: "{}",
          })
        ).status,
        403,
      );
      const signedIn = await request("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ email: "redactor@example.test", password }),
      });
      assert.equal(signedIn.status, 200);
      assert.match(signedIn.headers.get("set-cookie")!, /HttpOnly; SameSite=Strict/);
      assert.equal(signedIn.headers.get("cache-control"), "no-store, private");
      const cookie = signedIn.headers.get("set-cookie")!.split(";")[0]!;
      const referenceHeaders = {
        Cookie: cookie,
        "Content-Type": "application/json",
        Origin: origin,
      };
      const validReference = await request("/references", {
        method: "POST",
        headers: referenceHeaders,
        body: JSON.stringify({
          kind: "source",
          title: "Source URL normalization fixture",
          url: "HTTPS://example.com/authorized",
          license: "Test fixture",
          verified: false,
        }),
      });
      assert.equal(validReference.status, 201);
      const unsafeReference = await request("/references", {
        method: "POST",
        headers: referenceHeaders,
        body: JSON.stringify({
          kind: "source",
          title: "Rejected URL fixture",
          url: "https://fixture:fixture@example.com/",
          license: "Test fixture",
          verified: false,
        }),
      });
      assert.equal(unsafeReference.status, 400);
      const result = await request("/users", { headers: { Cookie: cookie } });
      assert.equal(result.status, 403);
      const injected = await request("/articles", {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ ...base, role: "superadministrador" }),
      });
      assert.equal(injected.status, 400);
      assert.equal(
        (await request("/logout", { method: "POST", headers: { Cookie: cookie, Origin: origin } }))
          .status,
        200,
      );
      assert.equal((await request("/session", { headers: { Cookie: cookie } })).status, 401);
      // Close the singleton opened by HTTP so the test runner can finish.
      const { getCmsPool } = await import("../src/features/cms/database.server.ts");
      await getCmsPool().end();
    },
  );
});
