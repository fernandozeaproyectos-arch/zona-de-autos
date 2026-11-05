import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import * as quality from "../src/features/quality/service.server.ts";
import type { ArticleDocument } from "../src/features/cms/model.ts";
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `quality_test_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex");
await test("quality approval blocks failed articles and revalidates explicit human decisions", async (t) => {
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
  await bootstrap(db, "admin@example.test", "Fixture admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Writer",
    password,
    role: "redactor",
  });
  await cms.createUser(db, admin, {
    email: "reviewer@example.test",
    name: "Editor",
    password,
    role: "editor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor,
    editor = (await login(db, "reviewer@example.test", password)).actor;
  await cms.addReference(db, writer, "source", {
    title: "Fixture licensed source",
    url: "https://example.com/source",
    license: "Isolated fixture rights",
    verified: false,
  });
  const refs = await cms.references(db, writer),
    source = refs.sources[0]!;
  await cms.verifySource(db, editor, source.id, true);
  const base: ArticleDocument = {
    title: "Informe editorial original de automoción con evidencia",
    slug: "quality-fixture",
    excerpt:
      "Resumen original de una prueba editorial aislada, con una fuente registrada y revisión independiente de calidad.",
    authorId: refs.authors.find((a) => a.user_id === writer.id)!.id,
    categoryId: refs.terms.find((t) => t.kind === "category")!.id,
    tagIds: [],
    sourceIds: [source.id],
    blocks: [
      {
        type: "paragraph",
        text: "Contenido original de fixture para comprobar persistencia y trazabilidad editorial sin publicar en producción.",
      },
    ],
  };
  const detail = (id: string, actor = editor) => cms.articleDetail(db, actor, id);
  const run = async (id: string, actor = editor) =>
    quality.runQuality(db, actor, id, { version: (await detail(id, actor)).lock_version });
  const review = async (
    id: string,
    report: { runId: string; result: Awaited<ReturnType<typeof run>>["result"] },
    patch: Record<string, unknown> = {},
    actor = editor,
  ) =>
    quality.reviewQuality(db, actor, id, {
      version: (await detail(id, actor)).lock_version,
      runId: report.runId,
      decision: "approve",
      reason: "Revisión humana explícita de la fixture aislada y de sus alertas",
      acknowledgedAlerts: report.result.findings
        .filter((f) => f.severity === "alert")
        .map((f) => f.id),
      highRiskApproved: report.result.risks.length > 0,
      checklist: Object.fromEntries(quality.checklistKeys.map((k) => [k, true])),
      ...patch,
    });
  let id = "";
  await t.test(
    "failed article cannot be approved by status transition or by overriding errors",
    async () => {
      id = await cms.createArticle(db, writer, {
        ...base,
        blocks: [{ type: "paragraph", text: "Fecha 2026-02-30" }],
      });
      const report = await run(id);
      assert.equal((await detail(id)).state, "requires_verification");
      assert.ok(
        report.result.findings.some((f) => f.code === "INVALID_DATE" && f.severity === "error"),
      );
      await assert.rejects(review(id, report), { code: "QUALITY_ERRORS" });
      await assert.rejects(
        cms.transition(db, editor, id, (await detail(id)).lock_version, "approved"),
        { code: "QUALITY_ERRORS" },
      );
    },
  );
  await t.test(
    "editor can reject and correct a section with immutable revision history",
    async () => {
      const report = await run(id);
      await review(id, report, {
        decision: "reject",
        reason: "Fecha imposible; devolver para corregir con evidencia",
      });
      const old = await detail(id);
      await quality.correctSection(db, editor, id, {
        version: old.lock_version,
        index: 0,
        block: {
          type: "paragraph",
          text: "Texto corregido de fixture sin la fecha imposible, con contexto editorial original.",
        },
        reason: "Se retira la fecha inválida y se conserva el resto del artículo",
      });
      const corrected = await detail(id);
      assert.equal(corrected.history.length, 2);
      assert.equal(corrected.history[1]!.document.blocks[0]!.type, "paragraph");
      assert.equal(corrected.state, "draft");
      assert.ok(corrected.audit.some((e) => e.action === "quality_section_corrected"));
      assert.equal(corrected.approved_revision_id, null);
    },
  );
  await t.test(
    "regeneration is explicitly unavailable and never fabricates a replacement",
    async () => {
      const old = await detail(id);
      const result = await quality.requestSectionRegeneration(db, editor, id, {
        version: old.lock_version,
        index: 0,
        instructions: "Regenerar únicamente con hechos sustentados y conservar citas",
      });
      assert.equal(result.state, "blocked");
      assert.equal(result.changed, false);
      assert.equal((await detail(id)).current_revision_id, old.current_revision_id);
      assert.equal((await quality.qualityOverview(db, editor, id)).requests.length, 1);
    },
  );
  await t.test(
    "independent reviewer must acknowledge all alerts and checklist before editorial approval",
    async () => {
      await cms.transition(
        db,
        admin,
        id,
        (await detail(id, admin)).lock_version,
        "requires_verification",
      );
      const report = await run(id, admin);
      await assert.rejects(review(id, report, {}, editor), { code: "INDEPENDENT_REVIEW" });
      await assert.rejects(review(id, report, { acknowledgedAlerts: [] }, admin), {
        code: "QUALITY_CHECKLIST_REQUIRED",
      });
      await review(id, report, {}, admin);
      await cms.transition(db, admin, id, (await detail(id, admin)).lock_version, "approved");
      assert.equal((await detail(id)).state, "approved");
      await cms.transition(db, admin, id, (await detail(id, admin)).lock_version, "published");
      assert.equal((await detail(id)).state, "published");
    },
  );
  await t.test("changes invalidate quality even if an old approved revision exists", async () => {
    const old = await detail(id);
    await assert.rejects(
      cms.saveArticle(db, writer, id, old.lock_version, {
        ...base,
        title: "Cambio de titular con aprobación anterior inválida",
      }),
      { code: "FORBIDDEN" },
    );
    await cms.saveArticle(db, admin, id, old.lock_version, {
      ...base,
      title: "Cambio de titular con aprobación anterior inválida",
    });
    await cms.transition(db, editor, id, (await detail(id)).lock_version, "requires_verification");
    await assert.rejects(
      cms.transition(db, editor, id, (await detail(id)).lock_version, "approved"),
      { code: "QUALITY_STALE" },
    );
  });
  await t.test(
    "high-risk content needs explicit approval and retains real human traceability",
    async () => {
      const risky = await cms.createArticle(db, writer, {
        ...base,
        slug: "quality-high-risk",
        title: "Retiro de seguridad comunicado para una fixture",
      });
      await cms.transition(
        db,
        editor,
        risky,
        (await detail(risky)).lock_version,
        "requires_verification",
      );
      const report = await run(risky);
      await assert.rejects(review(risky, report, { highRiskApproved: false }), {
        code: "HIGH_RISK_REVIEW_REQUIRED",
      });
      await review(risky, report);
      await cms.transition(db, editor, risky, (await detail(risky)).lock_version, "approved");
      const overview = await quality.qualityOverview(db, editor, risky);
      assert.equal(overview.reviews[0].high_risk_approved, true);
      assert.ok((await detail(risky)).audit.some((e) => e.action === "quality_approve"));
    },
  );
  await t.test(
    "source changes block scheduled publication and require new human approval",
    async () => {
      const scheduled = await cms.createArticle(db, writer, { ...base, slug: "quality-scheduled" });
      await cms.transition(
        db,
        editor,
        scheduled,
        (await detail(scheduled)).lock_version,
        "requires_verification",
      );
      const report = await run(scheduled);
      await review(scheduled, report);
      await cms.transition(
        db,
        editor,
        scheduled,
        (await detail(scheduled)).lock_version,
        "approved",
      );
      await cms.transition(
        db,
        editor,
        scheduled,
        (await detail(scheduled)).lock_version,
        "scheduled",
        new Date(Date.now() + 60000).toISOString(),
      );
      await db.query("UPDATE cms_articles SET scheduled_at=now()-interval '1 minute' WHERE id=$1", [
        scheduled,
      ]);
      await cms.verifySource(db, editor, source.id, false);
      assert.equal(await cms.runDuePublications(db), 0);
      const blocked = await detail(scheduled);
      assert.equal(blocked.state, "requires_verification");
      assert.equal(blocked.scheduled_at, null);
      assert.equal(blocked.published_revision_id, null);
      assert.ok(blocked.audit.some((e) => e.action === "scheduled_quality_blocked"));
      await cms.verifySource(db, editor, source.id, true);
    },
  );
  await t.test(
    "reports and decisions are immutable and writer cannot approve or correct via quality",
    async () => {
      await assert.rejects(db.query("UPDATE cms_quality_runs SET input_hash='tamper'"));
      await assert.rejects(db.query("DELETE FROM cms_quality_reviews"));
      const report = await run(id);
      await assert.rejects(review(id, report, {}, writer), { code: "FORBIDDEN" });
      await assert.rejects(
        quality.correctSection(db, writer, id, {
          version: (await detail(id)).lock_version,
          index: 0,
          block: { type: "paragraph", text: "No autorizado" },
          reason: "Forbidden test mutation",
        }),
        { code: "FORBIDDEN" },
      );
      await assert.rejects(
        quality.requestSectionRegeneration(db, writer, id, {
          version: (await detail(id)).lock_version,
          index: 0,
          instructions: "Forbidden generation request",
        }),
        { code: "FORBIDDEN" },
      );
    },
  );
});
