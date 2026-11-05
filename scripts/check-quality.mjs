import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
  AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated _test database required");
const schema = `quality_browser_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex"),
  base = "http://127.0.0.1:5181",
  shots = process.env.SCREENSHOT_DIR;
let created = false,
  browser,
  server;
if (shots) mkdirSync(shots, { recursive: true });
try {
  await control.query(`CREATE SCHEMA ${schema}`);
  created = true;
  for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(
      readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
    );
  await bootstrap(db, "admin@example.test", "Fixture quality admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  for (const [name, role] of [
    ["writer", "redactor"],
    ["editor", "editor"],
  ])
    await cms.createUser(db, admin, {
      email: `${name}@example.test`,
      name: `Fixture ${name}`,
      password,
      role,
    });
  const writer = (await login(db, "writer@example.test", password)).actor;
  await cms.addReference(db, writer, "source", {
    title: "Fixture source for quality review",
    url: "https://example.com/quality-source",
    license: "Local fixture rights only",
    verified: false,
  });
  const refs = await cms.references(db, writer);
  await cms.verifySource(db, admin, refs.sources[0].id, true);
  const id = await cms.createArticle(db, writer, {
    title: "Control de calidad de una fixture automotriz",
    slug: "quality-browser-fixture",
    excerpt:
      "Resumen original de la prueba aislada de aprobación humana, sin contenido periodístico real ni publicación productiva.",
    authorId: refs.authors.find((a) => a.user_id === writer.id).id,
    categoryId: refs.terms.find((t) => t.kind === "category").id,
    sourceIds: [refs.sources[0].id],
    tagIds: [],
    blocks: [
      {
        type: "paragraph",
        text: "La fecha 2026-02-30 es deliberadamente inválida en esta fixture.",
      },
    ],
  });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "dev",
      "--host",
      "127.0.0.1",
      "--port",
      "5181",
      "--strictPort",
    ],
    {
      env: { ...process.env, APP_ENV: "development", CMS_DATABASE_URL: url.href },
      stdio: "ignore",
    },
  );
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw new Error("Quality browser server exited");
    try {
      if ((await fetch(`${base}/admin`)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(ready);
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  const pageErrors = [];
  const open = async (email) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      timezoneId: "America/Bogota",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.goto(`${base}/admin`);
    await page.getByLabel("Correo", { exact: true }).fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar al CMS", exact: true }).click();
    await page.getByRole("button", { name: "Abrir artículo", exact: true }).click();
    return page;
  };
  const editor = await open("editor@example.test");
  const run = async (page) => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith("/quality/run") && r.request().method() === "POST",
      ),
      page.getByRole("button", { name: "Ejecutar control de calidad", exact: true }).click(),
    ]);
    assert.equal(response.status(), 200);
    await page.getByText(/Informe vigente\./).waitFor();
    return await response.json();
  };
  const failed = await run(editor);
  assert.ok(failed.result.findings.some((f) => f.code === "INVALID_DATE"));
  await editor
    .getByLabel("Motivo de calidad y tratamiento de alertas", { exact: true })
    .fill("Se rechaza la fecha imposible de la fixture para corregirla");
  assert.equal(
    await editor
      .getByRole("button", { name: "Aprobar control de calidad", exact: true })
      .isDisabled(),
    true,
  );
  await editor.getByRole("button", { name: "Rechazar para corrección", exact: true }).click();
  await editor.getByText(/Última decisión de calidad: Rechazada/).waitFor();
  await editor.getByText("Corregir o solicitar regeneración de sección", { exact: true }).click();
  await editor
    .getByLabel("Motivo o instrucciones de sección", { exact: true })
    .fill("Corregir a partir de evidencia sin inventar una fecha");
  await editor
    .getByRole("button", { name: "Solicitar regeneración de sección", exact: true })
    .click();
  await editor.getByRole("status").filter({ hasText: "Regeneración bloqueada" }).waitFor();
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM cms_revisions WHERE article_id=$1", [id]))
      .rows[0].n,
    1,
  );
  await editor
    .getByLabel("Texto de sección corregida", { exact: true })
    .fill(
      "Se comunica un retiro preventivo de seguridad en esta fixture aislada; el editor revisa las fuentes y no atribuye responsabilidad a terceros.",
    );
  await editor.getByRole("button", { name: "Guardar corrección de sección", exact: true }).click();
  await editor.getByRole("button", { name: "Ver versión 2", exact: true }).waitFor();
  const reviewer = await open("admin@example.test");
  await reviewer.getByRole("button", { name: "Enviar a verificación", exact: true }).click();
  await reviewer.getByText("Requiere verificación", { exact: true }).waitFor();
  const report = await run(reviewer);
  assert.deepEqual(
    report.result.findings.filter((f) => f.severity === "error"),
    [],
  );
  assert.ok(report.result.risks.includes("retiros"));
  for (const c of await reviewer.locator(".quality-alerts input[type=checkbox]").all())
    await c.check();
  for (const c of await reviewer.getByRole("checkbox", { name: /^He comprobado:/ }).all())
    await c.check();
  await reviewer
    .getByLabel("Motivo de calidad y tratamiento de alertas", { exact: true })
    .fill("Revisión humana independiente de seguridad, fuentes, cifras y alertas de la fixture");
  await reviewer.getByRole("button", { name: "Aprobar control de calidad", exact: true }).click();
  await reviewer.getByRole("alert").filter({ hasText: "Aprueba explícitamente" }).waitFor();
  await reviewer
    .getByRole("checkbox", {
      name: "Apruebo explícitamente el contenido de alto riesgo después de revisar su sustento",
      exact: true,
    })
    .check();
  await reviewer.getByRole("button", { name: "Aprobar control de calidad", exact: true }).click();
  await reviewer
    .getByRole("status")
    .filter({ hasText: "Aprobación humana de calidad registrada" })
    .waitFor();
  for (const width of [390, 1440]) {
    await reviewer.setViewportSize({ width, height: 1000 });
    assert.ok(
      await reviewer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    );
    const result = await new AxeBuilder({ page: reviewer })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      [],
    );
    if (shots) await reviewer.screenshot({ path: `${shots}/quality-${width}.png`, fullPage: true });
  }
  await reviewer.getByRole("button", { name: "Aprobar revisión", exact: true }).click();
  await reviewer.getByRole("button", { name: "Publicar revisión aprobada", exact: true }).click();
  await reviewer
    .getByRole("button", { name: "Crear nueva edición en borrador", exact: true })
    .waitFor();
  const final = (
    await db.query(
      "SELECT state,current_revision_id,published_revision_id FROM cms_articles WHERE id=$1",
      [id],
    )
  ).rows[0];
  assert.equal(final.state, "published");
  assert.equal(final.current_revision_id, final.published_revision_id);
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM cms_revisions WHERE article_id=$1", [id]))
      .rows[0].n,
    2,
  );
  assert.deepEqual(pageErrors, []);
  console.log(
    "Quality browser passed: confirmed failure blocked, rejection/correction history, unavailable regeneration, explicit high-risk independent approval and local publication; mobile/desktop axe passed",
  );
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((r) => {
      server.once("exit", r);
      setTimeout(r, 3000);
    });
  }
  await db.end();
  if (created) await control.query(`DROP SCHEMA ${schema} CASCADE`);
  await control.end();
}
