import { checkVehiclesBrowser } from "../tests/helpers/vehicles-browser.mjs";
import { approveQualityFixture } from "../tests/helpers/quality-fixture.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { articleFormats } from "../src/features/cms/model.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("An isolated CMS_TEST_DATABASE_URL ending in _test is required");
const schema = `magazine_browser_${randomBytes(8).toString("hex")}`;
const url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection });
const db = new pg.Pool({ connectionString: url.href });
const password = randomBytes(24).toString("hex");
const port = Number(process.env.MAGAZINE_TEST_PORT ?? 5176),
  base = `http://127.0.0.1:${port}`;
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) mkdirSync(screenshots, { recursive: true });
let browser,
  server,
  schemaCreated = false;
try {
  await control.query(`CREATE SCHEMA ${schema}`);
  schemaCreated = true;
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
    title: "FIXTURE source, isolated test only",
    url: "https://example.com/fixture",
    license: "Fixture license",
    verified: false,
  });
  const refs = await cms.references(db, writer);
  const source = refs.sources[0];
  await cms.verifySource(db, reviewer, source.id, true);
  const author = refs.authors.find((author) => author.user_id === writer.id);
  const category = refs.terms.find((term) => term.slug === "noticias");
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
    if (server.exitCode !== null) throw new Error("Magazine test server exited");
    try {
      if ((await fetch(base)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "Magazine server readiness timed out");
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
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await page.locator(".magazine-card").count(), 0);
  await page.getByText("Todavía no hay videos publicados.", { exact: true }).waitFor();
  if (screenshots)
    await page.screenshot({ path: `${screenshots}/magazine-home-empty.png`, fullPage: true });
  const ids = {};
  const titles = {};
  const doc = (format, slug) => ({
    title: `FIXTURE ${format} — validación aislada`,
    slug,
    excerpt:
      "Contenido sintético exclusivo de un esquema temporal de pruebas. Nunca se publica en producción.",
    authorId: author.id,
    categoryId: category.id,
    tagIds: [],
    sourceIds: [source.id],
    format,
    blocks:
      format === "ranking"
        ? [
            {
              type: "ranking",
              items: [
                {
                  title: "Puesto de prueba",
                  text: "Justificación sintética para comprobar la plantilla.",
                },
                { title: "Otro puesto de prueba", text: "Segunda justificación de prueba." },
              ],
            },
          ]
        : format === "guia"
          ? [
              {
                type: "step",
                title: "Preparación de prueba",
                text: "Instrucciones sintéticas para verificar la lectura móvil.",
              },
              {
                type: "step",
                title: "Comprobación de prueba",
                text: "Segundo paso de una prueba aislada.",
              },
            ]
          : format === "entrevista"
            ? [
                {
                  type: "qa",
                  question: "¿Cómo se verifica esta plantilla?",
                  answer:
                    "Esta respuesta es una fixture aislada; no representa una entrevista real.",
                },
              ]
            : format === "comparativa"
              ? [
                  {
                    type: "comparison",
                    caption: "Comparación sintética de prueba",
                    columns: ["Criterio", "Fixture A", "Fixture B"],
                    rows: [
                      ["Método", "Dato sintético A", "Dato sintético B"],
                      [
                        "Observación",
                        "Texto extenso de comprobación de lectura y desplazamiento horizontal",
                        "Otro texto sintético",
                      ],
                    ],
                  },
                ]
              : [
                  {
                    type: "paragraph",
                    text: "Este párrafo comprueba la lectura del artículo en móvil y escritorio. Es una fixture de pruebas aislada, no una noticia real.",
                  },
                  { type: "heading", level: 2, text: "Contexto de la prueba" },
                  {
                    type: "paragraph",
                    text: "Los textos se mantienen legibles, con fuentes accesibles y sin contenido HTML ejecutable.",
                  },
                ],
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
    ...(format === "analisis"
      ? { keyPoints: ["Punto de análisis sintético", "Segunda clave de la prueba"] }
      : {}),
    ...(format === "patrocinado"
      ? { sponsor: { name: "Patrocinador de prueba aislada", url: "https://example.com/sponsor" } }
      : {}),
  });
  const publish = async (id, actor = reviewer) => {
    let article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "requires_verification");
    article = await cms.articleDetail(db, actor, id);
    await approveQualityFixture(db, actor, id);
    article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "approved");
    article = await cms.articleDetail(db, actor, id);
    await cms.transition(db, actor, id, article.lock_version, "published");
  };
  for (const format of articleFormats) {
    const document = doc(format, `fixture-${format}`);
    const id = await cms.createArticle(db, writer, document);
    ids[format] = id;
    titles[format] = document.title;
    await publish(id);
  }
  await cms.createArticle(db, writer, {
    ...doc("noticia", "private-fixture"),
    title: "PRIVATE_DRAFT_NEVER_RENDER",
  });
  const staff = await context.newPage();
  await staff.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
  await staff.getByRole("button", { name: "Entrar al CMS" }).waitFor();
  await staff.getByLabel("Correo", { exact: true }).fill("admin@example.test");
  await staff.getByLabel("Contraseña", { exact: true }).fill(password);
  await staff.getByRole("button", { name: "Entrar al CMS" }).click();
  await staff.getByRole("button", { name: "Portada", exact: true }).click();
  const hero = staff.getByRole("group", { name: "En portada", exact: true });
  await hero.getByLabel("Título del módulo").fill("FIXTURE portada administrada");
  await hero.getByLabel("Selección de artículos").selectOption("manual");
  await hero.getByLabel(titles.noticia, { exact: true }).check();
  await hero.getByRole("button", { name: "Guardar módulo", exact: true }).click();
  await staff
    .getByRole("status")
    .filter({ hasText: "Configuración de portada guardada." })
    .waitFor();
  const selection = staff.getByRole("group", { name: "Selección editorial", exact: true });
  await selection.getByLabel(titles.guia, { exact: true }).check();
  await selection.getByRole("button", { name: "Guardar módulo", exact: true }).click();
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { level: 1, name: titles.noticia }).waitFor();
  assert.ok(!(await page.content()).includes("PRIVATE_DRAFT_NEVER_RENDER"));
  assert.ok(!(await page.content()).includes('"articleIds"'));
  if (screenshots)
    await page.screenshot({ path: `${screenshots}/magazine-home-fixtures.png`, fullPage: true });
  const audit = async (target) => {
    const result = await new AxeBuilder({ page: target })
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
  await audit(page);
  if (!process.argv.includes("--vehicles-only")) {
    for (const format of articleFormats) {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        const response = await page.goto(`${base}/articulos/fixture-${format}`, {
          waitUntil: "domcontentloaded",
        });
        assert.equal(response.status(), 200);
        assert.equal(response.headers()["cache-control"], "no-store");
        await page.getByRole("heading", { level: 1, name: titles[format] }).waitFor();
        const metrics = await page.locator(".article-copy").evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            font: parseFloat(style.fontSize),
            line: parseFloat(style.lineHeight),
            overflow: document.documentElement.scrollWidth > window.innerWidth,
          };
        });
        assert.ok(metrics.font >= 17);
        assert.ok(metrics.line / metrics.font >= 1.7);
        assert.equal(metrics.overflow, false, `${format} overflow at ${width}`);
        if (format === "comparativa")
          await page.getByRole("table", { name: "Comparación sintética de prueba" }).waitFor();
        if (format === "patrocinado") {
          await page
            .locator(".sponsor-disclosure strong")
            .filter({ hasText: "Contenido patrocinado" })
            .waitFor();
          assert.match(
            await page.getByRole("link", { name: "Conocer al patrocinador" }).getAttribute("rel"),
            /sponsored/,
          );
        }
        await audit(page);
        if (screenshots && width === 390)
          await page.screenshot({
            path: `${screenshots}/template-${format}-390-light.png`,
            fullPage: true,
          });
        await page.getByRole("button", { name: "Modo oscuro" }).click();
        await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
        await audit(page);
        if (screenshots && width === 390)
          await page.screenshot({
            path: `${screenshots}/template-${format}-390-dark.png`,
            fullPage: true,
          });
        await page.getByRole("button", { name: "Modo oscuro" }).click();
        await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
      }
      console.log(`Verified ${format}: public SSR, mobile/desktop readability, light/dark, axe`);
    }
    for (const path of ["/articulos", "/secciones/noticias", "/secciones/guias", "/zona-ia"]) {
      const response = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
      assert.equal(response.status(), 200);
      await page.getByRole("heading", { level: 1 }).waitFor();
      const broken = await page
        .locator('a[href^="#"]')
        .evaluateAll((links) =>
          links
            .filter((link) => !document.getElementById(link.getAttribute("href").slice(1)))
            .map((link) => link.getAttribute("href")),
        );
      assert.deepEqual(broken, []);
    }
    const privateResponse = await page.goto(`${base}/articulos/private-fixture`, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(privateResponse.status(), 404);
    assert.ok(!(await page.content()).includes("PRIVATE_DRAFT_NEVER_RENDER"));
    let original = await cms.articleDetail(db, reviewer, ids.noticia);
    await cms.saveArticle(db, reviewer, ids.noticia, original.lock_version, {
      ...original.revision.document,
      title: "PRIVATE_PENDING_REVISION",
      slug: "renamed-fixture-noticia",
    });
    const before = await fetch(`${base}/articulos/fixture-noticia`);
    assert.equal(before.status, 200);
    assert.ok(!(await before.text()).includes("PRIVATE_PENDING_REVISION"));
    original = await cms.articleDetail(db, reviewer, ids.noticia);
    await cms.saveArticle(db, reviewer, ids.noticia, original.lock_version, {
      ...original.revision.document,
      title: "FIXTURE noticia renombrada",
    });
    await publish(ids.noticia, admin);
    const redirect = await fetch(`${base}/articulos/fixture-noticia`, { redirect: "manual" });
    assert.equal(redirect.status, 301);
    assert.ok(redirect.headers.get("location").includes("/articulos/renamed-fixture-noticia"));
    const current = await cms.articleDetail(db, reviewer, ids.noticia);
    await cms.transition(db, reviewer, ids.noticia, current.lock_version, "archived");
    assert.equal((await fetch(`${base}/articulos/renamed-fixture-noticia`)).status, 404);
  }
  await checkVehiclesBrowser({
    page,
    staff,
    db,
    admin,
    writer,
    reviewer,
    base,
    audit,
    shots: screenshots,
    articleId: ids.analisis,
  });
  assert.deepEqual(errors, []);
  console.log(
    process.argv.includes("--vehicles-only")
      ? "Focused vehicle browser passed; magazine fixtures and real CMS curation used for setup"
      : "Magazine browser passed: empty states, real CMS curation, eight public templates, draft isolation, published snapshots, real 301 aliases, archive withdrawal, route navigation and mobile accessibility",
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
