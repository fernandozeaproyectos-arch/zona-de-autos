import { approveQualityBrowser } from "../tests/helpers/quality-fixture.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import { createUser } from "../src/features/cms/service.server.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("An isolated CMS_TEST_DATABASE_URL ending in _test is required");
const schema = `cms_browser_${randomBytes(8).toString("hex")}`;
const url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection });
const db = new pg.Pool({ connectionString: url.href });
const password = randomBytes(24).toString("hex");
let browser, server;
let schemaCreated = false;
const port = Number(process.env.CMS_TEST_PORT ?? 5175);
const base = `http://127.0.0.1:${port}`;
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) mkdirSync(screenshots, { recursive: true });
try {
  await control.query(`CREATE SCHEMA ${schema}`);
  schemaCreated = true;
  for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(
      readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
    );
  await bootstrap(db, "admin@example.test", "Administrador de prueba local", password);
  const { actor } = await login(db, "admin@example.test", password);
  await createUser(db, actor, {
    email: "writer@example.test",
    name: "Redactor de prueba local",
    password,
    role: "redactor",
  });
  await createUser(db, actor, {
    email: "reviewer@example.test",
    name: "Editor de prueba local",
    password,
    role: "editor",
  });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "dev",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    {
      env: { ...process.env, APP_ENV: "development", CMS_DATABASE_URL: url.href },
      stdio: "ignore",
    },
  );
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error("CMS test server exited");
    try {
      if ((await fetch(`${base}/admin`)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "CMS test server readiness timed out");
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });
  const errors = [];
  const open = async (email) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(`${base}/admin`);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["x-robots-tag"], /noindex/);
    await page.getByRole("button", { name: "Entrar al CMS" }).waitFor();
    await page.getByLabel("Correo", { exact: true }).fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar al CMS" }).click();
    await page.getByRole("heading", { name: "Artículos", exact: true }).waitFor();
    return page;
  };
  const admin = await open("admin@example.test");
  await admin.getByRole("button", { name: "Fuentes y medios", exact: true }).click();
  await admin.getByLabel("URL HTTPS", { exact: true }).fill("https://example.com/fuente-de-prueba");
  await admin
    .getByLabel("Licencia o autorización documentada")
    .fill("Fixture de pruebas; no es una fuente editorial real");
  await admin.getByLabel("Título de la fuente").fill("Fuente de prueba aislada");
  await admin.getByLabel("He comprobado la fuente y sus derechos de uso").check();
  await admin.getByRole("button", { name: "Guardar registro", exact: true }).click();
  await admin.getByText("Fuente de prueba aislada", { exact: true }).waitFor();
  const writer = await open("writer@example.test");
  assert.equal(
    await writer.getByRole("button", { name: "Usuarios y roles", exact: true }).count(),
    0,
  );
  await writer.getByRole("button", { name: "Crear artículo", exact: true }).click();
  await writer.getByLabel("Título", { exact: true }).fill("Artículo aislado para validar el CMS");
  await writer.getByLabel("Slug", { exact: true }).fill("articulo-de-prueba-local");
  await writer
    .getByLabel("Resumen", { exact: true })
    .fill("Contenido sintético usado únicamente en una base temporal de pruebas.");
  await writer.getByLabel(/Fuente de prueba aislada/).check();
  await writer.getByRole("button", { name: "+ Párrafo", exact: true }).click();
  await writer
    .getByRole("region", { name: "Bloque 1", exact: true })
    .getByLabel("Texto", { exact: true })
    .fill("Texto de prueba sin publicación externa.");
  await writer.getByRole("button", { name: "Previsualizar", exact: true }).click();
  await writer
    .getByRole("heading", { name: "Artículo aislado para validar el CMS", exact: true })
    .waitFor();
  await writer.getByRole("button", { name: "Volver al editor", exact: true }).click();
  await writer.getByRole("button", { name: "Guardar borrador", exact: true }).click();
  await writer.getByRole("heading", { name: "Editar artículo", exact: true }).waitFor();
  await writer.getByLabel("Título", { exact: true }).fill("Artículo persistido y revisado");
  await writer.getByRole("button", { name: "Guardar nueva versión", exact: true }).click();
  await writer.getByRole("button", { name: "Ver versión 2", exact: true }).waitFor();
  await writer.reload();
  await writer.getByRole("button", { name: "Abrir artículo", exact: true }).click();
  await writer.getByLabel("Título", { exact: true }).waitFor();
  assert.equal(
    await writer.getByLabel("Título", { exact: true }).inputValue(),
    "Artículo persistido y revisado",
  );
  await writer.getByRole("button", { name: "Enviar a verificación", exact: true }).click();
  await writer.getByText("Requiere verificación", { exact: true }).waitFor();
  const reviewer = await open("reviewer@example.test");
  await reviewer.getByRole("button", { name: "Abrir artículo", exact: true }).click();
  await approveQualityBrowser(reviewer);
  await reviewer.getByRole("button", { name: "Aprobar revisión", exact: true }).click();
  await reviewer.getByRole("button", { name: "Publicar revisión aprobada", exact: true }).waitFor();
  const id = (await db.query("SELECT id FROM cms_articles")).rows[0].id;
  const version = (await db.query("SELECT lock_version FROM cms_articles WHERE id=$1", [id]))
    .rows[0].lock_version;
  const denied = await writer.evaluate(
    async ({ id, version }) => {
      const response = await fetch(`/api/cms/articles/${id}/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: "published", version }),
      });
      return response.status;
    },
    { id, version },
  );
  assert.equal(denied, 403);
  await reviewer.getByRole("button", { name: "Publicar revisión aprobada", exact: true }).click();
  await reviewer.getByText("Publicado", { exact: true }).waitFor();
  const persisted = (
    await db.query(
      "SELECT state,current_revision_id,published_revision_id FROM cms_articles WHERE id=$1",
      [id],
    )
  ).rows[0];
  assert.equal(persisted.state, "published");
  assert.equal(persisted.published_revision_id, persisted.current_revision_id);
  assert.equal(
    (await db.query("SELECT id FROM cms_revisions WHERE article_id=$1", [id])).rowCount,
    2,
  );
  await reviewer.getByRole("button", { name: "Ver versión 1", exact: true }).click();
  await reviewer
    .getByRole("heading", { name: "Artículo aislado para validar el CMS", exact: true })
    .waitFor();
  for (const width of [390, 1440]) {
    await reviewer.setViewportSize({ width, height: 1000 });
    assert.ok(
      await reviewer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `CMS overflow at ${width}`,
    );
    const audit = await new AxeBuilder({ page: reviewer })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      audit.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      [],
    );
    if (screenshots)
      await reviewer.screenshot({ path: `${screenshots}/cms-${width}.png`, fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(
    "CMS browser passed: real login, draft persistence after reload, editing, private preview, independent review, writer publication denied, publication and immutable history; mobile/desktop axe passed",
  );
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      server.once("exit", resolve);
      setTimeout(resolve, 3000);
    });
  }
  await db.end();
  if (schemaCreated) await control.query(`DROP SCHEMA ${schema} CASCADE`);
  await control.end();
}
