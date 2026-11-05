import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { seoFixture } from "../tests/helpers/seo-fixture.mjs";
import * as business from "../src/features/business/service.server.ts";
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
  AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `business_browser_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex"),
  port = Number(process.env.BUSINESS_TEST_PORT ?? 5185),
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
    eventRequests = [],
    externalRequests = [];
  let insightsRequests = 0,
    releaseSlots,
    slotsGate;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/insights/")) insightsRequests++;
    if (r.url().endsWith("/api/insights/event")) eventRequests.push(r.postDataJSON());
  });
  await context.route("https://merchant.example.test/**", async (r) => {
    externalRequests.push(r.request().url());
    await r.abort();
  });
  await context.route(base + "/api/business/slots", async (r) => {
    await slotsGate;
    await r.fulfill({ json: { placements: await business.publicSlots(db) } });
  });
  await context.addInitScript(() => {
    window.__slotShifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        if (!e.hadRecentInput)
          window.__slotShifts.push({
            at: e.startTime,
            value: e.value,
            nodes: e.sources.map((s) => ({
              tag: s.node?.tagName,
              cls: s.node?.className,
              inside: !!s.node?.closest?.("[data-ad-slot]"),
            })),
          });
    }).observe({ type: "layout-shift", buffered: true });
  });
  const audit = async () => {
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "No page overflow",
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
  const campaign = await business.createCampaign(db, admin, {
    slot: "home-banner",
    sponsor: "Anunciante original de fixture",
    title: "Campaña original sin script externo",
    body: "Texto original de prueba para validar reserva y publicidad identificada.",
    url: "https://merchant.example.test/campaign",
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 86400000).toISOString(),
    authorized: true,
  });
  const shifts = [];
  for (const width of [390, 1440]) {
    slotsGate = new Promise((resolve) => {
      releaseSlots = resolve;
    });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.getByText("Espacio publicitario reservado", { exact: true }).waitFor();
    const dimensions = () =>
      page.locator('[data-ad-slot="home-banner"]').evaluate((e) => ({
        height: e.getBoundingClientRect().height,
        nextTop: e.nextElementSibling.getBoundingClientRect().top,
      }));
    await page.locator(".brand-fallback").first().waitFor();
    const before = await dimensions();
    if (width === 390)
      await business.campaignState(db, admin, campaign.id, {
        state: "active",
        reason: "Activación original aislada para medir reserva",
      });
    const start = await page.evaluate(() => performance.now());
    releaseSlots();
    await page.getByText("Campaña original sin script externo", { exact: true }).waitFor();
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const after = await dimensions();
    assert.deepEqual(after, before);
    const cls = await page.evaluate(
      (start) => window.__slotShifts.filter((e) => e.at >= start).reduce((s, e) => s + e.value, 0),
      start,
    );
    assert.ok(cls <= 0.001, JSON.stringify(await page.evaluate(() => window.__slotShifts)));
    shifts.push({ width, cls, height: after.height });
    await audit();
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/reserved-ad-${width}.png`, fullPage: true });
    }
  }
  assert.equal(insightsRequests, 0);
  assert.equal(externalRequests.length, 0);
  assert.equal((await context.cookies()).filter((c) => c.name === "zona_insights").length, 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("zona-insights-choice-v1")), null);
  const sf = await seoFixture(db, admin, writer),
    affiliate = {
      authorized: true,
      disclosure:
        "Afiliación original de fixture: podemos recibir comisión por compra sin alterar el criterio editorial.",
      links: [
        {
          label: "Comercio original de prueba",
          merchant: "Comercio de fixture",
          url: "https://merchant.example.test/affiliate",
        },
      ],
    };
  const article = await sf.create("publicidad-declarada", {
    title: "Publicación comercial original de prueba",
    format: "patrocinado",
    sponsor: { name: "Patrocinador de fixture" },
    affiliate,
  });
  await sf.publish(article);
  await page.goto(base + "/articulos/publicidad-declarada");
  await page
    .getByRole("heading", { name: "Publicación comercial original de prueba", exact: true })
    .waitFor();
  await page
    .locator(".sponsor-disclosure strong")
    .filter({ hasText: "Contenido patrocinado" })
    .waitFor();
  await page.getByRole("heading", { name: "Enlaces de afiliación", exact: true }).waitFor();
  assert.equal(
    await page.locator(".affiliate-disclosure a").getAttribute("rel"),
    "sponsored nofollow noopener noreferrer",
  );
  await capture("declared-affiliation");
  assert.equal(insightsRequests, 0);
  await page.goto(base + "/comercial");
  await page
    .getByText("El formulario comercial aún no está habilitado.", { exact: false })
    .waitFor();
  assert.equal(await page.locator('input[name="email"]').count(), 0);
  await page.goto(base + "/privacidad");
  const insight = (type, pageName) =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/insights/event") &&
        r.request().postDataJSON().event === type &&
        (!pageName || r.request().postDataJSON().page === pageName),
    );
  let observed = insight("page_view", "privacy");
  await page.getByRole("button", { name: "Aceptar medición propia", exact: true }).click();
  assert.equal((await observed).status(), 200);
  await page
    .getByText("Medición propia activada durante 30 días. Puedes retirarla aquí.", { exact: true })
    .waitFor();
  observed = insight("page_view", "article");
  await page.goto(base + "/articulos/publicidad-declarada");
  assert.equal((await observed).status(), 200);
  // A real click is observed; prevent only leaving the isolated test site.
  await page
    .locator(".affiliate-disclosure a")
    .evaluate((e) =>
      e.addEventListener("click", (event) => event.preventDefault(), { once: true }),
    );
  observed = insight("affiliate_click", "article");
  await page.locator(".affiliate-disclosure a").click();
  assert.equal((await observed).status(), 200);
  const measured = await business.board(db, admin);
  assert.equal(measured.daily[0].views, 2);
  assert.equal(measured.daily[0].interactions, 1);
  await page.goto(base + "/admin");
  await page.getByLabel("Correo", { exact: true }).fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar al CMS", exact: true }).click();
  await page.getByRole("button", { name: "Monetización y analítica", exact: true }).click();
  await page.getByRole("table", { name: "Eventos propios por día UTC", exact: true }).waitFor();
  await page.getByText("Clics en afiliación · article: 1", { exact: true }).waitFor();
  await capture("real-analytics-panel");
  await page
    .getByLabel("Motivo del cambio (mínimo 10 caracteres)", { exact: true })
    .fill("Configurar recepción comercial original aislada");
  await page
    .getByLabel("Habilitar consultas comerciales con aviso autorizado", { exact: true })
    .check();
  await page
    .getByLabel("Responsable del tratamiento", { exact: true })
    .fill("Responsable original de fixture aislado");
  await page.getByLabel("Correo de privacidad", { exact: true }).fill("privacy@example.test");
  await page
    .getByLabel("Aviso para consultas comerciales", { exact: true })
    .fill(
      "Aviso de fixture original: datos solo para responder esta consulta, sin marketing ni terceros. Borrado con código privado o contacto de privacidad.",
    );
  await page.getByRole("button", { name: "Guardar configuración comercial", exact: true }).click();
  await page.getByText("Cambio guardado con auditoría.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Cerrar campaña", exact: true }).click();
  await page
    .getByText("Anunciante original de fixture · home-banner · closed", { exact: true })
    .waitFor();
  observed = insight("page_view", "commercial");
  await page.goto(base + "/comercial");
  assert.equal((await observed).status(), 200);
  await page.getByLabel("Nombre", { exact: true }).fill("Lector original de fixture");
  await page.getByLabel("Correo de contacto", { exact: true }).fill("reader@example.test");
  await page.getByLabel("Empresa (opcional)", { exact: true }).fill("Empresa de fixture");
  await page
    .getByLabel("Mensaje comercial", { exact: true })
    .fill("Consulta original comercial de prueba aislada, sin datos sensibles.");
  await page.getByRole("button", { name: "Enviar consulta comercial", exact: true }).click();
  assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 0);
  await page.getByRole("checkbox").check();
  observed = insight("commercial_submit", "commercial");
  await page.getByRole("button", { name: "Enviar consulta comercial", exact: true }).click();
  assert.equal((await observed).status(), 200);
  await page.getByText("Consulta recibida en el registro del medio.", { exact: false }).waitFor();
  assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 1);
  assert.ok(
    !(await page.evaluate(() => JSON.stringify(localStorage))).includes("reader@example.test"),
  );
  await capture("commercial-consent");
  const codes = await page.locator("code").allTextContents();
  await page.getByLabel("Identificador de consulta", { exact: true }).fill(codes[0]);
  await page.getByLabel("Código privado de borrado", { exact: true }).fill(codes[1]);
  await page.getByRole("button", { name: "Borrar mi consulta comercial", exact: true }).click();
  await page.getByText("Solicitud de borrado procesada.", { exact: false }).waitFor();
  assert.equal((await db.query("SELECT 1 FROM business_leads")).rowCount, 0);
  observed = insight("page_view", "privacy");
  await page.goto(base + "/privacidad");
  await observed;
  await capture("privacy-control");
  const revoked = page.waitForResponse((r) => r.url().endsWith("/api/insights/revoke"));
  await page.getByRole("button", { name: "Rechazar y borrar medición", exact: true }).click();
  assert.equal((await revoked).status(), 200);
  await page.getByText("Medición desactivada.", { exact: false }).waitFor();
  assert.equal((await db.query("SELECT 1 FROM insights_events")).rowCount, 0);
  assert.equal((await db.query("SELECT 1 FROM insights_visitors")).rowCount, 0);
  assert.equal((await context.cookies()).filter((c) => c.name === "zona_insights").length, 0);
  const before = insightsRequests;
  await page.goto(base + "/articulos/publicidad-declarada");
  await page.getByRole("heading", { name: "Enlaces de afiliación", exact: true }).waitFor();
  assert.equal(insightsRequests, before);
  for (const event of eventRequests) {
    assert.deepEqual(Object.keys(event).sort(), ["event", "id", "page"]);
    assert.ok(!JSON.stringify(event).includes("reader@example.test"));
  }
  assert.equal(externalRequests.length, 0);
  const privateContext = await browser.newContext({ extraHTTPHeaders: { "Sec-GPC": "1" } });
  await privateContext.addInitScript(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
  );
  await privateContext.route("https://zona-de-autos.lovable.app/**", (r) => r.abort());
  const privatePage = await privateContext.newPage();
  let signalRequests = 0;
  privatePage.on("request", (r) => {
    if (r.url().includes("/api/insights/")) signalRequests++;
  });
  await privatePage.goto(base + "/privacidad");
  await privatePage
    .getByText("Estado: desactivada por señal de privacidad del navegador.", { exact: true })
    .waitFor();
  assert.equal(
    await privatePage
      .getByRole("button", { name: "Aceptar medición propia", exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(signalRequests, 0);
  await privateContext.close();
  assert.deepEqual(errors, []);
  console.log(
    "Business browser passed: reserved ad geometry/CLS " +
      JSON.stringify(shifts) +
      "; labelled sponsorship/affiliation, no pre-consent telemetry or third-party requests, real events/dashboard, CMS activation, explicit commercial consent/erasure, revoke/GPC and 390/1440 axe",
  );
} catch (error) {
  console.error(error);
  if (browser) {
    const p = browser.contexts()[0]?.pages()[0];
    if (p)
      console.error("Fixture state", p.url(), (await p.locator("body").innerText()).slice(-4000));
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
