import { checkOperationsBrowser } from "../tests/helpers/operations-browser.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap } from "../src/features/cms/auth.server.ts";
import { workOne } from "../src/features/rss/worker.server.ts";
import { rssTlsFixture } from "../tests/helpers/rss-tls.mjs";
import { checkEventsBrowser } from "../tests/helpers/events-browser.mjs";
import { checkFactsBrowser } from "../tests/helpers/facts-browser.mjs";
import { checkGlossaryBrowser } from "../tests/helpers/glossary-browser.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test is required");
const schema = `rss_browser_${randomBytes(8).toString("hex")}`;
const url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection });
const db = new pg.Pool({ connectionString: url.href });
const password = randomBytes(24).toString("hex");
const port = Number(process.env.RSS_TEST_PORT ?? 5178);
const base = `http://127.0.0.1:${port}`;
let browser,
  server,
  fixture,
  schemaCreated = false;
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
try {
  await control.query(`CREATE SCHEMA ${schema}`);
  schemaCreated = true;
  for (const file of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((file) => file.endsWith(".sql"))
    .sort())
    await db.query(
      readFileSync(new URL(`../database/migrations/${file}`, import.meta.url), "utf8"),
    );
  fixture = await rssTlsFixture();
  await bootstrap(db, "rss-admin@example.test", "Fixture RSS administrator", password);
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
    if (server.exitCode !== null) throw new Error("RSS test server exited");
    try {
      if ((await fetch(`${base}/admin`)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    timezoneId: "America/Bogota",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Entrar al CMS" }).waitFor();
  await page.getByLabel("Correo", { exact: true }).fill("rss-admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar al CMS" }).click();
  await page.getByRole("button", { name: "RSS y monitoreo", exact: true }).click();
  await page.getByText("No hay feeds registrados.", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Añadir feed", exact: true }).click();
  await page
    .getByLabel("URL RSS/Atom HTTPS", { exact: true })
    .fill("https://browser.example.test/rss");
  await page.getByLabel("Medio", { exact: true }).fill("FIXTURE fuente de prueba");
  await page.getByRole("button", { name: "Guardar feed", exact: true }).click();
  await page.getByRole("heading", { name: "FIXTURE fuente de prueba", exact: true }).waitFor();
  assert.equal((await db.query("SELECT state,authorized FROM rss_feeds")).rows[0].state, "pending");
  await page.getByRole("button", { name: "Editar feed", exact: true }).click();
  await page
    .getByLabel("Licencia o condiciones de uso")
    .fill("Permiso de prueba aislada; no es una fuente real");
  await page
    .getByLabel("Evidencia de autorización")
    .fill("Fixture autorizada solo para validar localmente");
  await page
    .getByLabel("He comprobado la autorización para registrar títulos, fechas y enlaces")
    .check();
  await page.getByLabel("La licencia permite conservar resúmenes").check();
  await page.getByLabel("Estado", { exact: true }).selectOption("active");
  await page.getByRole("button", { name: "Guardar feed", exact: true }).click();
  await page.getByRole("button", { name: "Encolar lectura", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Solicitud encolada" }).waitFor();
  assert.equal((await db.query("SELECT count(*)::int AS total FROM rss_runs")).rows[0].total, 0);
  assert.equal(await workOne(db, fixture.transport), true);
  await page.getByRole("button", { name: "Actualizar salud", exact: true }).click();
  await page.getByText("Consulta correcta", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Entradas y logs", exact: true }).click();
  await page.getByRole("link", { name: "FIXTURE title 1", exact: true }).waitFor();
  await page.getByText("Datos normalizados y procedencia", { exact: true }).click();
  await page.getByText("rss-metadata-v1", { exact: false }).waitFor();
  await page.getByText("Autor desconocido; no se inventa atribución.", { exact: true }).waitFor();
  assert.equal(
    (await db.query("SELECT count(*)::int AS total FROM rss_feed_items")).rows[0].total,
    1,
  );
  await db.query("UPDATE rss_host_limits SET next_allowed_at=now()-interval '1 second'");
  await page.getByRole("button", { name: "Encolar lectura", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Solicitud encolada" }).waitFor();
  await workOne(db, fixture.transport);
  await page.getByRole("button", { name: "Actualizar salud", exact: true }).click();
  await page.getByText("Sin cambios (304)", { exact: false }).waitFor();
  assert.equal(
    (await db.query("SELECT count(*)::int AS total FROM rss_feed_items")).rows[0].total,
    1,
  );
  const a11y = async () => {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((violation) => ({
        id: violation.id,
        targets: violation.nodes.map((node) => node.target),
      })),
      [],
    );
  };
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await a11y();
    if (shots) await page.screenshot({ path: `${shots}/rss-health-${width}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Cerrar detalle", exact: true }).click();
  await page.getByRole("button", { name: "Dar de baja", exact: true }).click();
  await page.getByText("Baja", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Encolar lectura", exact: true }).isDisabled(),
    true,
  );
  assert.equal(await workOne(db, fixture.transport), false);
  await page.getByRole("button", { name: "Importar fuentes", exact: true }).click();
  await page
    .getByLabel("Contenido del archivo")
    .fill("url,medium\nhttps://imported.example.test/rss,Fixture importada");
  await page.getByRole("button", { name: "Validar importación", exact: true }).click();
  await page.getByText("1 filas válidas", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Importar pendientes", exact: true }).click();
  await page.getByRole("heading", { name: "Fixture importada", exact: true }).waitFor();
  assert.equal(
    (await db.query("SELECT count(*)::int AS total FROM rss_feeds WHERE state='active'")).rows[0]
      .total,
    0,
  );
  await page.getByRole("button", { name: "Cerrar importación", exact: true }).click();
  await page.getByRole("button", { name: "Añadir feed", exact: true }).click();
  await page
    .getByLabel("URL RSS/Atom HTTPS", { exact: true })
    .fill("https://failure.example.test/bad");
  await page.getByLabel("Medio", { exact: true }).fill("FIXTURE origen con error");
  await page.getByLabel("Licencia o condiciones de uso").fill("Permiso fixture");
  await page.getByLabel("Evidencia de autorización").fill("Prueba local de error");
  await page
    .getByLabel("He comprobado la autorización para registrar títulos, fechas y enlaces")
    .check();
  await page.getByLabel("Estado", { exact: true }).selectOption("active");
  await page.getByRole("button", { name: "Guardar feed", exact: true }).click();
  const badCard = page
    .locator("li")
    .filter({ has: page.getByRole("heading", { name: "FIXTURE origen con error", exact: true }) })
    .first();
  await badCard.getByRole("button", { name: "Encolar lectura", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Solicitud encolada" }).waitFor();
  await workOne(db, fixture.transport);
  await page.getByRole("button", { name: "Actualizar salud", exact: true }).click();
  await page.getByText("Con errores", { exact: true }).waitFor();
  await badCard.getByRole("button", { name: "Entradas y logs", exact: true }).click();
  await page.getByText("XML inválido o estructura no admitida.", { exact: true }).last().waitFor();
  await a11y();
  await checkEventsBrowser({ page, db, fixture, a11y, shots });
  await checkFactsBrowser({ page, db, a11y, shots });
  await checkGlossaryBrowser({ page, db, a11y, shots });
  await checkOperationsBrowser({ page, db, fixture, a11y, shots });
  assert.equal(
    (await db.query("SELECT count(*)::int AS total FROM cms_articles")).rows[0].total,
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "RSS browser passed: real login, pending registration, authorization, enqueue vs actual HTTPS read, 304 without duplicates, health/logs, soft removal and CSV preview/import; mobile/desktop axe passed",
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
  if (fixture) await fixture.close();
  await db.end();
  if (schemaCreated) await control.query(`DROP SCHEMA ${schema} CASCADE`);
  await control.end();
}
