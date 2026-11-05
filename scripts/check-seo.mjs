import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { seoFixture } from "../tests/helpers/seo-fixture.mjs";
import { vehicleFixture } from "../tests/helpers/vehicle-fixture.mjs";
import { seoPng } from "../tests/helpers/seo-png.mjs";
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
  AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `seo_browser_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex");
const port = Number(process.env.SEO_TEST_PORT ?? 5181),
  base = `http://127.0.0.1:${port}`,
  canonical = "https://zonadeautos.example.test",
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
  await bootstrap(db, "admin@example.test", "Fixture SEO admin", password);
  const admin = (await login(db, "admin@example.test", password)).actor;
  for (const role of ["redactor", "editor"])
    await cms.createUser(db, admin, {
      email: `${role}@example.test`,
      name: `Fixture ${role}`,
      password,
      role,
    });
  const writer = (await login(db, "redactor@example.test", password)).actor,
    editor = (await login(db, "editor@example.test", password)).actor;
  const fx = await seoFixture(db, admin, writer),
    id = await fx.create("seo-browser", {
      title: "Prueba editorial de descubrimiento y lectura",
      seo: {
        title: "Título SEO de prueba aprobada",
        description: "Descripción SEO aprobada en prueba aislada",
        socialMediaId: fx.media.id,
      },
      blocks: [
        {
          type: "paragraph",
          text: Array.from(
            { length: 12 },
            () =>
              "Contenido sintético original para evaluar lectura y estructura, sin representar noticias ni hechos comerciales reales.",
          ).join(" "),
        },
        { type: "image", mediaId: fx.media.id },
      ],
    });
  await fx.publish(id);
  await fx.create("seo-draft-never-index", { title: "PRIVATE_SEO_DRAFT_NEVER_RENDER" });
  const vf = await vehicleFixture(db, admin, writer);
  for (const e of [vf.brand, vf.model, vf.generation, vf.variant]) await vf.publish(e.id);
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
      env: {
        ...process.env,
        APP_ENV: "development",
        CMS_DATABASE_URL: url.href,
        SEO_SITE_URL: canonical,
        SEO_INDEXING_ENABLED: "true",
      },
      stdio: "ignore",
    },
  );
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("SEO server exited");
    try {
      if ((await fetch(base)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(ready, "SEO server readiness timed out");
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 1000 },
    deviceScaleFactor: 1,
    timezoneId: "America/Bogota",
  });
  const images = {
    "seo-large.png": seoPng(1600, 1000),
    "seo-medium.png": seoPng(960, 600),
    "seo-small.png": seoPng(640, 400),
  };
  await context.route("https://media.example.test/**", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1);
    const body = images[name];
    return body
      ? route.fulfill({
          contentType: "image/png",
          headers: {
            "Timing-Allow-Origin": "*",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
          body,
        })
      : route.abort();
  });
  await context.route("https://zona-de-autos.lovable.app/**", (route) => route.abort());
  await context.addInitScript(() => {
    window.__seoMetrics = { lcp: null, cls: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__seoMetrics.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__seoMetrics.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const audit = async (target) => {
    const result = await new AxeBuilder({ page: target })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      [],
    );
  };
  const initial = await page.goto(base + "/articulos/seo-browser", { waitUntil: "networkidle" });
  assert.equal(initial.status(), 200);
  assert.equal(initial.headers()["x-robots-tag"], "noindex, follow");
  await page
    .getByRole("heading", { level: 1, name: "Prueba editorial de descubrimiento y lectura" })
    .waitFor();
  assert.equal(await page.title(), "Título SEO de prueba aprobada | Zona de Autos");
  assert.equal(await page.locator('link[rel="canonical"]').count(), 1);
  assert.equal(
    await page.locator('link[rel="canonical"]').getAttribute("href"),
    canonical + "/articulos/seo-browser",
  );
  assert.equal(await page.locator('meta[name="robots"]').count(), 1);
  assert.equal(
    await page.locator('meta[property="og:url"]').getAttribute("content"),
    canonical + "/articulos/seo-browser",
  );
  const graph = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) => nodes.map((n) => JSON.parse(n.textContent)));
  assert.equal(graph.length, 1);
  assert.ok(graph[0]["@graph"].some((n) => n["@type"] === "NewsArticle"));
  assert.ok(graph[0]["@graph"].some((n) => n["@type"] === "BreadcrumbList"));
  const cover = page.locator(".article-cover img");
  await page.waitForFunction(() => document.querySelector(".article-cover img")?.naturalWidth > 0);
  assert.ok((await cover.evaluate((img) => img.currentSrc)).endsWith("seo-small.png"));
  assert.equal(await cover.getAttribute("loading"), "eager");
  assert.equal(await page.locator(".article-copy img").getAttribute("loading"), "lazy");
  assert.equal(await (await fetch(base + "/robots.txt")).text(), "User-agent: *\nDisallow: /\n");
  assert.ok(!(await (await fetch(base + "/sitemap.xml")).text()).includes("<loc>"));
  const redirect = await fetch(base + "/articulos/?page=01&utm_source=fixture", {
    redirect: "manual",
  });
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get("location"), "/articulos");
  for (const path of ["/articulos", "/secciones/noticias"]) {
    const response = await fetch(base + path, { redirect: "manual" });
    assert.equal(response.status, 200, `Default page must not redirect back to page=1: ${path}`);
  }
  assert.equal((await fetch(base + "/articulos?page=1000")).status, 404);
  const legacy = await fetch(`${base}/vehiculos/${vf.variant.id}`, { redirect: "manual" });
  assert.equal(legacy.status, 301);
  const semantic = legacy.headers.get("location");
  assert.ok(semantic.includes("fixture-marca-fixture-modelo"));
  const samples = [];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (let trial = 0; trial < 3; trial++) {
      await page.goto(base + "/articulos/seo-browser", { waitUntil: "networkidle" });
      await page.waitForFunction(
        () => document.querySelector(".article-cover img")?.naturalWidth > 0,
      );
      await page.waitForFunction(() => !document.querySelector(".theme-toggle").disabled);
      const interactionMs = await page.evaluate(async () => {
        const start = performance.now();
        document.querySelector(".theme-toggle").click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return performance.now() - start;
      });
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        return {
          ...window.__seoMetrics,
          ttfb: nav.responseStart - nav.requestStart,
          htmlBytes: nav.encodedBodySize,
          currentSrc: document.querySelector(".article-cover img").currentSrc,
        };
      });
      samples.push({ width, ...metrics, interactionMs });
    }
    await audit(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/seo-article-${width}.png`, fullPage: true });
    }
    await page.goto(base + semantic);
    await page.getByRole("heading", { level: 1, name: "FIXTURE Versión" }).waitFor();
    assert.equal(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
      canonical + semantic,
    );
    await audit(page);
  }
  const percentile = (values, p) =>
    [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
  const report = {
    scope:
      "Local warmed Vite/Chromium laboratory, unthrottled; synthetic licensed image fixtures; external logo blocked. Not field Core Web Vitals or a production SLA.",
    samples,
    p75: {
      lcpMs: percentile(
        samples.map((s) => s.lcp ?? Infinity),
        0.75,
      ),
      cls: percentile(
        samples.map((s) => s.cls),
        0.75,
      ),
      interactionMs: percentile(
        samples.map((s) => s.interactionMs),
        0.75,
      ),
      ttfbMs: percentile(
        samples.map((s) => s.ttfb),
        0.75,
      ),
    },
    fieldInp: null,
    mediaBytes: {
      original: images["seo-large.png"].length,
      mobile: images["seo-small.png"].length,
    },
    mobileImageSavings: 1 - images["seo-small.png"].length / images["seo-large.png"].length,
  };
  if (shots) writeFileSync(`${shots}/performance.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  assert.ok(report.p75.lcpMs <= 2500, "Local LCP exceeds 2.5s budget");
  assert.ok(report.p75.cls <= 0.1, "Local CLS exceeds 0.1 budget");
  assert.ok(report.p75.interactionMs <= 200, "Local interaction exceeds 200ms budget");
  assert.ok(report.mobileImageSavings > 0.7);
  assert.deepEqual(errors, []);
  const staff = await context.newPage();
  await staff.goto(base + "/admin");
  await staff.getByLabel("Correo", { exact: true }).fill("admin@example.test");
  await staff.getByLabel("Contraseña", { exact: true }).fill(password);
  await staff.getByRole("button", { name: "Entrar al CMS", exact: true }).click();
  const card = staff.locator("li").filter({
    has: staff.getByRole("heading", {
      name: "Prueba editorial de descubrimiento y lectura",
      exact: true,
    }),
  });
  await card.getByRole("button", { name: "Abrir artículo", exact: true }).click();
  await staff
    .getByLabel("Título para buscadores", { exact: true })
    .fill("SEO revisado <script>window.__seo_attack=true</script>");
  await staff
    .getByLabel("Descripción para buscadores", { exact: true })
    .fill("Descripción actualizada de prueba aislada");
  await staff
    .getByLabel("Nota de actualización para lectores", { exact: true })
    .fill("Se revisó el contexto de esta prueba aislada.");
  await staff.getByRole("button", { name: "Guardar nueva versión", exact: true }).click();
  await staff.getByRole("status").filter({ hasText: "Cambio guardado" }).waitFor();
  await page.goto(base + "/articulos/seo-browser");
  assert.equal(await page.title(), "Título SEO de prueba aprobada | Zona de Autos");
  await fx.publish(id, editor);
  await page.reload({ waitUntil: "networkidle" });
  assert.ok((await page.title()).startsWith("SEO revisado <script>"));
  assert.equal(await page.evaluate(() => window.__seo_attack), undefined);
  await page.getByRole("heading", { name: "Nota de actualización", exact: true }).waitFor();
  await audit(staff);
  await audit(page);
  assert.deepEqual(errors, []);
  console.log(
    "SEO browser passed: SSR metadata/canonical/JSON-LD, preview noindex/robots/sitemap, semantic vehicle redirect, responsive media, approved metadata isolation and updates, mobile/desktop axe, measured local performance",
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
