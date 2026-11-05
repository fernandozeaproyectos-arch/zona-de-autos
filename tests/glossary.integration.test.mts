import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import { createUser } from "../src/features/cms/service.server.ts";
import * as glossary from "../src/features/glossary/service.server.ts";
import type { Term, Guide } from "../src/features/glossary/model.ts";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `glossary_test_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex");
const term = (patch: Partial<Term> = {}): Term => ({
  lemma: "sin embargo",
  definition: "Conector de contraste original para revisión editorial.",
  category: "connectors",
  meaning: "contrast",
  synonyms: [
    {
      term: "no obstante",
      meaning: "contrast",
      contexts: ["general", "comparison"],
      forbiddenContexts: [],
      explanation: "Mantiene contraste, requiere lectura humana.",
    },
  ],
  examples: ["Es pequeño; sin embargo, tiene espacio."],
  forbiddenContexts: [],
  technicalLevel: "basic",
  region: "MX",
  protected: false,
  ...patch,
});
await test("glossary revisions, reviewed imports and immutable style guide use PostgreSQL", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture glossary editor", password);
  const actor = (await login(db, "admin@example.test", password)).actor;
  await createUser(db, actor, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
  const advise = (text = "sin embargo datoConfidencial", a = actor) =>
    glossary.glossaryAdvice(db, a, {
      text,
      context: "general",
      region: "MX",
      origin: "own_draft",
      protectedRanges: [],
    });
  const detail = (id: string) => glossary.glossaryDetail(db, actor, id);
  const review = async (id: string, decision: "submit" | "approve" | "reject" | "archive") => {
    const d = await detail(id);
    await glossary.reviewGlossaryRecord(db, actor, id, {
      version: d.record.lock_version,
      revisionId: d.record.current_revision_id,
      decision,
      reason: "Fixture contextual editorial review",
    });
  };
  const create = async (data: Term) =>
    (
      await glossary.saveGlossaryRecord(db, actor, {
        kind: "term",
        id: null,
        version: null,
        data,
        note: "Original fixture terminology, pending review",
      })
    ).id;
  let id = "";
  await t.test(
    "base guide is original, current and auditable; terminology begins empty",
    async () => {
      const g = await glossary.styleGuide(db, actor);
      assert.equal(g.active.revision_number, 1);
      assert.equal(g.reviews[0]!.actor_name, null);
      assert.ok(
        (g.active.data as Guide).sections.some((s) =>
          s.rules.some((r) => r.includes("ocultar copia")),
        ),
      );
      assert.equal((await glossary.glossaryCatalog(db, actor, {})).total, 0);
    },
  );
  await t.test("search, versioning and review gates use actual persisted records", async () => {
    id = await create(term());
    assert.equal((await glossary.glossaryCatalog(db, actor, { q: "obstante" })).total, 1);
    assert.equal(
      (await glossary.glossaryCatalog(db, actor, { q: "revision", category: "connectors" })).total,
      1,
    );
    assert.equal((await advise()).suggestions.length, 0);
    await review(id, "submit");
    await review(id, "approve");
    assert.equal((await advise()).suggestions[0]!.alternative, "no obstante");
    assert.ok((await detail(id)).record.reviewed_at);
  });
  await t.test(
    "editing a term preserves approved guidance until a new reviewed revision becomes active",
    async () => {
      const old = await detail(id);
      await glossary.saveGlossaryRecord(db, actor, {
        kind: "term",
        id,
        version: old.record.lock_version,
        data: term({ synonyms: [{ ...term().synonyms[0]!, term: "aun así" }] }),
        note: "Fixture second contextual alternative",
      });
      await assert.rejects(
        glossary.saveGlossaryRecord(db, actor, {
          kind: "term",
          id,
          version: old.record.lock_version,
          data: term(),
          note: "Stale fixture edit",
        }),
        { code: "CONFLICT" },
      );
      assert.equal((await advise()).suggestions[0]!.alternative, "no obstante");
      await review(id, "submit");
      await review(id, "reject");
      assert.equal((await advise()).suggestions[0]!.alternative, "no obstante");
      const d = await detail(id);
      await glossary.saveGlossaryRecord(db, actor, {
        kind: "term",
        id,
        version: d.record.lock_version,
        data: term({ synonyms: [{ ...term().synonyms[0]!, term: "aun así" }] }),
        note: "Fixture corrected revision for review",
      });
      await review(id, "submit");
      await review(id, "approve");
      assert.equal((await advise()).suggestions[0]!.alternative, "aun así");
      assert.equal((await detail(id)).revisions.length, 3);
      await assert.rejects(
        db.query("UPDATE editorial_glossary_revisions SET change_note='tamper'"),
      );
      await assert.rejects(db.query("DELETE FROM editorial_glossary_reviews"));
    },
  );
  await t.test("semantic mismatch is rejected independently of approval intentions", async () => {
    const bad = await create(
      term({
        lemma: "a pesar de ello",
        synonyms: [{ ...term().synonyms[0]!, term: "por tanto", meaning: "consequence" }],
      }),
    );
    await review(bad, "submit");
    await assert.rejects(review(bad, "approve"), { code: "SEMANTIC_MISMATCH" });
  });
  await t.test(
    "JSON imports are atomic, require rights, remain pending and never overwrite existing entries",
    async () => {
      const payload = {
        schemaVersion: 1,
        source: {
          label: "Original fixture dictionary",
          license: "Original test content",
          authorizationNote: "Authorized isolated fixture, no external dictionary copied",
        },
        terms: [term({ lemma: "además", meaning: "addition", synonyms: [] }), term()],
      };
      assert.equal(
        (
          await glossary.importDictionary(db, actor, {
            preview: true,
            rightsConfirmed: false,
            payload,
          })
        ).pending,
        1,
      );
      assert.equal(
        Number(
          (await db.query("SELECT count(*) AS n FROM editorial_dictionary_imports")).rows[0].n,
        ),
        0,
      );
      await assert.rejects(
        glossary.importDictionary(db, actor, { preview: false, rightsConfirmed: false, payload }),
        { code: "RIGHTS_REQUIRED" },
      );
      const r = await glossary.importDictionary(db, actor, {
        preview: false,
        rightsConfirmed: true,
        payload,
      });
      assert.equal(r.created, 1);
      assert.equal(r.duplicates, 1);
      const imported = (await glossary.glossaryCatalog(db, actor, { q: "además" })).records[0]!;
      assert.equal(imported.state, "pending_review");
      assert.equal(imported.approved_revision_id, null);
      assert.ok((await detail(imported.id)).revisions[0]!.import_id);
      await assert.rejects(
        glossary.importDictionary(db, actor, {
          preview: false,
          rightsConfirmed: true,
          payload: {
            ...payload,
            terms: [term({ lemma: "valid atomic" }), { ...term(), definition: "" }],
          },
        }),
      );
      assert.equal((await glossary.glossaryCatalog(db, actor, { q: "valid atomic" })).total, 0);
      await assert.rejects(
        glossary.importDictionary(db, actor, {
          preview: false,
          rightsConfirmed: true,
          payload: { ...payload, terms: [{ ...term(), approved: true }] },
        }),
      );
      await assert.rejects(db.query("DELETE FROM editorial_dictionary_imports"));
    },
  );
  await t.test(
    "one active style guide remains consistent while changes and reasons are audited",
    async () => {
      const old = await glossary.styleGuide(db, actor),
        data = { ...(old.record.data as Guide), title: "Guía revisada de fixture" };
      await glossary.saveGlossaryRecord(db, actor, {
        kind: "guide",
        id: old.record.id,
        version: old.record.lock_version,
        data,
        note: "Fixture guide revision with original rules",
      });
      assert.equal((await glossary.styleGuide(db, actor)).active.id, old.active.id);
      await review(old.record.id, "submit");
      await review(old.record.id, "approve");
      const active = await glossary.styleGuide(db, actor);
      assert.notEqual(active.active.id, old.active.id);
      assert.equal((await advise()).guideRevisionId, active.active.id);
      await assert.rejects(review(old.record.id, "archive"), { code: "STATE" });
    },
  );
  await t.test(
    "withdrawal removes approved use, imported duplicates cannot reactivate it, and no source text is logged",
    async () => {
      await review(id, "archive");
      assert.equal((await advise()).suggestions.length, 0);
      const d = await detail(id);
      assert.equal(d.record.approved_revision_id, null);
      assert.equal(d.revisions.length, 3);
      assert.equal(
        Number(
          (
            await db.query(
              "SELECT count(*) AS n FROM cms_audit WHERE action='glossary_consulted' AND details::text LIKE '%datoConfidencial%'",
            )
          ).rows[0].n,
        ),
        0,
      );
      assert.equal(Number((await db.query("SELECT count(*) AS n FROM cms_articles")).rows[0].n), 0);
    },
  );
  await t.test(
    "server permissions and CSRF protect changes while writer advice only uses approved versions",
    async () => {
      await assert.rejects(glossary.glossaryCatalog(db, writer, {}), { code: "FORBIDDEN" });
      await assert.rejects(
        glossary.saveGlossaryRecord(db, writer, {
          kind: "term",
          id: null,
          version: null,
          data: term(),
          note: "Forbidden test edit",
        }),
        { code: "FORBIDDEN" },
      );
      assert.equal((await advise("sin embargo", writer)).changed, false);
      process.env.CMS_DATABASE_URL = url.href;
      process.env.APP_ENV = "development";
      const { handleCmsRequest } = await import("../src/features/cms/http.server.ts");
      const req = async (path: string, options: RequestInit = {}) =>
        (await handleCmsRequest(new Request(`http://localhost/api/cms${path}`, options)))!;
      assert.equal((await req("/glossary")).status, 401);
      const sign = await req("/login", {
        method: "POST",
        headers: { Origin: "http://localhost", "Content-Type": "application/json" },
        body: JSON.stringify({ email: "writer@example.test", password }),
      });
      const cookie = sign.headers.get("set-cookie")!.split(";")[0]!;
      assert.equal((await req("/glossary", { headers: { Cookie: cookie } })).status, 403);
      assert.equal(
        (
          await req("/glossary/advice", {
            method: "POST",
            headers: { Cookie: cookie, Origin: "https://other.example" },
            body: "{}",
          })
        ).status,
        403,
      );
      const { getCmsPool } = await import("../src/features/cms/database.server.ts");
      await getCmsPool().end();
    },
  );
});
