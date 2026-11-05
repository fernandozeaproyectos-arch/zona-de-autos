import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { toolsFixture } from "../tests/helpers/tools-fixture.mjs";
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
  AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `community_browser_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex"),
  port = Number(process.env.COMMUNITY_TEST_PORT ?? 5184),
  base = `http://127.0.0.1:${port}`,
  shots = process.env.SCREENSHOT_DIR;
let browser,
  server,
  created = false;
try {
  await control.query(`CREATE SCHEMA ${schema}`);
  created = true;
  for (const f of readdirSync(new URL("../database/migrations/", import.meta.url))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(readFileSync(new URL(`../database/migrations/${f}`, import.meta.url), "utf8"));
  await bootstrap(db, "admin@example.test", "Fixture tools admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  await cms.createUser(db, admin, {
    email: "writer@example.test",
    name: "Fixture writer",
    password,
    role: "redactor",
  });
  const writer = (await login(db, "writer@example.test", password)).actor;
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
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Tools server exited");
    try {
      if ((await fetch(base)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(ready, "Tools server timed out");
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 1000 },
    timezoneId: "America/Bogota",
  });
  await context.route("https://zona-de-autos.lovable.app/**", (route) => route.abort());
  await context.route("https://media.example.test/**", (route) => route.abort());
  const page = await context.newPage(),
    errors = [],
    thirdParty = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("https://www.youtube-nocookie.com/**", async (route) => {
    thirdParty.push(route.request().url());
    await route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html lang='es'><title>Reproductor aislado de prueba</title><body>Fixture de iframe, sin proveedor real.</body></html>",
    });
  });
  const audit = async () => {
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Horizontal page overflow",
    );
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    assert.deepEqual(
      r.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      [],
    );
  };
  const capture = async (name) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await audit();
      if (shots) {
        mkdirSync(shots, { recursive: true });
        await page.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
      }
    }
  };
  await page.goto(base + "/comunidad");
  await page.getByText("No hay encuestas abiertas.", { exact: true }).waitFor();
  assert.equal((await context.cookies()).filter((c) => c.name === "zona_community").length, 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("zona-favorites-v1")), null);
  assert.equal(await page.locator('input[type="email"]').count(), 0);
  await capture("community-empty");
  await page.goto(base + "/zona-ia");
  await page.waitForFunction(
    () => document.querySelector('.community-page input[name="question"]')?.disabled === false,
  );
  await page.getByLabel("Tu pregunta o tema", { exact: true }).fill("electrificación");
  await page.getByRole("button", { name: "Consultar fuentes internas", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Acepta la cookie funcional" }).waitFor();
  assert.equal((await context.cookies()).filter((c) => c.name === "zona_community").length, 0);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Consultar fuentes internas", exact: true }).click();
  await page.getByRole("heading", { name: "Evidencia insuficiente", exact: true }).waitFor();
  assert.equal(new URL(page.url()).search, "");
  const fx = await toolsFixture(db, admin, writer);
  await page.getByLabel("Tu pregunta o tema", { exact: true }).fill("Modelo");
  await page.getByRole("button", { name: "Consultar fuentes internas", exact: true }).click();
  await page.getByRole("heading", { name: "Fuentes encontradas", exact: true }).waitFor();
  assert.ok((await page.locator('.advisor-citations a[href^="/vehiculos/"]').count()) > 0);
  assert.ok((await page.locator('.advisor-citations a[href^="/articulos/"]').count()) > 0);
  await capture("advisor");
  // Actual CMS UI creates and activates an original isolated poll.
  await page.goto(base + "/admin");
  await page.getByLabel("Correo", { exact: true }).fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar al CMS", exact: true }).click();
  await page.getByRole("button", { name: "Comunidad", exact: true }).click();
  await page.getByRole("heading", { name: "Zona IA y comunidad", exact: true }).waitFor();
  const local = (d) =>
    new Date(d)
      .toLocaleString("sv-SE", { timeZone: "America/Bogota" })
      .replace(" ", "T")
      .slice(0, 16);
  await page
    .getByLabel("Pregunta", { exact: true })
    .fill("Encuesta original aislada de navegación");
  await page
    .getByLabel("Opciones, una por línea (2–6)", { exact: true })
    .fill("Preferencia uno\nPreferencia dos");
  await page.getByLabel("Inicio", { exact: true }).fill(local(Date.now() - 60000));
  await page.getByLabel("Cierre", { exact: true }).fill(local(Date.now() + 86400000));
  await page.getByRole("button", { name: "Crear borrador de encuesta", exact: true }).click();
  await page.getByText("Encuesta original aislada de navegación", { exact: true }).waitFor();
  await page
    .getByLabel("Motivo de cambio (mínimo 10 caracteres)", { exact: true })
    .fill("Activación editorial de encuesta aislada");
  await page.getByRole("button", { name: "Activar encuesta", exact: true }).click();
  await page.getByText("active · 0 votos actuales", { exact: true }).waitFor();
  await capture("community-cms");
  await page.goto(base + "/comunidad");
  await page.getByRole("checkbox").check();
  await page.getByLabel("Preferencia uno", { exact: true }).check();
  await page.getByRole("button", { name: "Registrar voto", exact: true }).click();
  await page.getByText("Voto registrado.", { exact: true }).waitFor();
  await page.getByText("Preferencia uno: 1 votos", { exact: true }).waitFor();
  await capture("community-vote");
  await page.goto(base + "/articulos/" + (await cms.articleDetail(db, admin, fx.article)).slug);
  await page
    .getByRole("button", { name: "Activar favoritos locales y guardar", exact: true })
    .click();
  await page.reload();
  await page.getByRole("button", { name: "Quitar de favoritos", exact: true }).waitFor();
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("zona-favorites-v1")).items),
    [{ kind: "article", id: fx.article }],
  );
  await page.goto(base + "/comunidad");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Consultar favoritos guardados", exact: true }).click();
  await page
    .getByRole("link", { name: "Lectura pública para herramientas", exact: true })
    .waitFor();
  await capture("favorites");
  await page
    .getByRole("button", { name: "Borrar favoritos y retirar permiso local", exact: true })
    .click();
  assert.equal(await page.evaluate(() => localStorage.getItem("zona-favorites-v1")), null);
  await page.getByRole("button", { name: "Borrar sesión y mis votos", exact: true }).click();
  await page
    .getByText("Sesión y votos eliminados. Los favoritos locales se borran por separado.", {
      exact: true,
    })
    .waitFor();
  assert.equal((await context.cookies()).filter((c) => c.name === "zona_community").length, 0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM community_votes")).rows[0].n, 0);
  await cms.addReference(db, admin, "media", {
    url: "https://www.youtube-nocookie.com/embed/abcdefghijk",
    alt: "Video original aislado con consentimiento",
    mimeType: "video/youtube",
    license: "Fixture original autorizada solo en test",
    attribution: "Equipo de prueba aislada",
    captionsUrl: "https://media.example.test/captions.vtt",
  });
  const media = (await cms.references(db, admin)).media.find(
    (m) => m.mime_type === "video/youtube",
  );
  const article = await fx.sf.create("multimedia-community", {
    title: "Multimedia original aislada",
    blocks: [
      {
        type: "paragraph",
        text: "Texto original aislado para comprobar rendimiento y consentimiento multimedia.",
      },
      { type: "video", mediaId: media.id },
    ],
  });
  await fx.sf.publish(article);
  await page.goto(base + "/articulos/multimedia-community");
  await page.getByRole("button", { name: "Permitir y cargar video", exact: true }).waitFor();
  assert.equal(await page.locator("iframe,video,track").count(), 0);
  assert.equal(thirdParty.length, 0);
  await capture("video-before-consent");
  await page.getByRole("button", { name: "Permitir y cargar video", exact: true }).click();
  await page.locator("iframe").waitFor();
  await page.waitForFunction(
    () => document.querySelector("iframe")?.getBoundingClientRect().height > 0,
  );
  assert.equal(thirdParty.length, 1);
  assert.ok(thirdParty[0].includes("autoplay=0"));
  assert.equal(await page.locator("iframe").getAttribute("loading"), "lazy");
  await capture("video-after-consent");
  await page.getByRole("button", { name: "Retirar permiso y cerrar video", exact: true }).click();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.reload();
  await page.getByRole("button", { name: "Permitir y cargar video", exact: true }).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(thirdParty.length, 1);
  assert.deepEqual(errors, []);
  console.log(
    "Community browser passed: real cited retrieval and abstention, opt-in/forget, CMS polls and vote persistence, local favorites, zero video requests before consent, lazy bounded embed and revocation, 390/1440 axe",
  );
} catch (error) {
  console.error(error);
  if (browser) {
    const p = browser.contexts()[0]?.pages()[0];
    if (p)
      console.error(
        "Fixture browser state",
        p.url(),
        (await p.locator("body").innerText()).slice(-4000),
      );
  }
  throw error;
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
