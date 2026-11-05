import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { toolsFixture } from "../tests/helpers/tools-fixture.mjs";
import { vehicleBoard, saveVehicleSource } from "../src/features/vehicles/service.server.ts";
import { comparisonPath, toolPath } from "../src/features/tools/model.ts";
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
  AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const connection = process.env.CMS_TEST_DATABASE_URL;
if (!connection || !new URL(connection).pathname.endsWith("_test"))
  throw new Error("Isolated CMS_TEST_DATABASE_URL ending in _test required");
const schema = `tools_browser_${randomBytes(8).toString("hex")}`,
  url = new URL(connection);
url.searchParams.set("options", `-c search_path=${schema}`);
const control = new pg.Pool({ connectionString: connection }),
  db = new pg.Pool({ connectionString: url.href }),
  password = randomBytes(24).toString("hex"),
  port = Number(process.env.TOOLS_TEST_PORT ?? 5183),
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
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const audit = async () => {
    if (shots && !(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/overflow.png`, fullPage: true });
    }
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      JSON.stringify(
        await page.evaluate(() => ({
          url: location.pathname,
          width: innerWidth,
          scroll: document.documentElement.scrollWidth,
          wrappers: [...document.querySelectorAll("main, .tool-table-wrap")].map((e) => ({
            cls: e.className,
            w: e.getBoundingClientRect().width,
            overflow: getComputedStyle(e).overflowX,
            x: e.getBoundingClientRect().x,
            right: e.getBoundingClientRect().right,
          })),
          overflow: [...document.querySelectorAll("body *")]
            .filter(
              (e) =>
                e.getBoundingClientRect().right > innerWidth &&
                getComputedStyle(e).position !== "fixed",
            )
            .filter((e) => !e.closest(".tool-table-wrap"))
            .slice(0, 20)
            .map((e) => ({
              tag: e.tagName,
              cls: e.className,
              width: e.getBoundingClientRect().width,
            })),
        })),
      ),
    );
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      [],
    );
  };
  await page.goto(base + "/buscar?q=vehículo");
  await page
    .getByText(
      "No encontramos contenido público verificable con esos términos. Prueba otra marca, modelo o palabra.",
      { exact: true },
    )
    .waitFor();
  await audit();
  await page.goto(base + "/comparador");
  await page
    .getByText("No hay versiones seleccionadas. Busca por marca o modelo para empezar.", {
      exact: true,
    })
    .waitFor();
  await audit();
  const fx = await toolsFixture(db, admin, writer);
  await page.goto(base + "/buscar");
  await page.getByLabel("Qué buscas", { exact: true }).fill("magnetismo");
  await page.getByRole("button", { name: "Buscar en el medio", exact: true }).click();
  await page
    .getByRole("link", { name: "Lectura pública para herramientas", exact: true })
    .waitFor();
  assert.ok(page.url().includes("q=magnetismo"));
  assert.equal(
    await page.locator('meta[name="robots"]').getAttribute("content"),
    "noindex, follow",
  );
  await audit();
  await page.getByLabel("Qué buscas", { exact: true }).fill("PRIVATE_SEARCH_CANARY");
  await page.getByRole("button", { name: "Buscar en el medio", exact: true }).click();
  await page
    .getByText(
      "No encontramos contenido público verificable con esos términos. Prueba otra marca, modelo o palabra.",
      { exact: true },
    )
    .waitFor();
  await page.goto(base + "/comparador");
  await page.getByLabel("Marca, modelo o versión", { exact: true }).fill("Modelo");
  await page.getByLabel("Año modelo", { exact: true }).fill("2026");
  await page.getByRole("button", { name: "Buscar y aplicar alcance", exact: true }).click();
  await page.getByRole("link", { name: "Añadir FIXTURE Versión", exact: true }).click();
  await page.getByRole("link", { name: "Añadir FIXTURE Versión Dos", exact: true }).click();
  await page
    .getByRole("heading", { name: "Diferencias y datos documentados", exact: true })
    .waitFor();
  const comparisonUrl = page.url();
  assert.ok(comparisonUrl.includes("ids="));
  const consumption = page.locator("tr").filter({
    has: page.getByText("Consumo combinado de combustible (L/100 km)", { exact: true }),
  });
  assert.equal(await consumption.getAttribute("class"), "comparison-different");
  assert.deepEqual(await consumption.locator("td strong").allTextContents(), ["0", "5"]);
  const missing = page
    .locator("tr")
    .filter({ has: page.getByText("Potencia (kW)", { exact: true }) });
  assert.ok((await missing.innerText()).includes("No disponible"));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await audit();
    if (width === 390) {
      const table = page.getByRole("region", { name: "Tabla de comparación", exact: true });
      await table.focus();
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => document.querySelector(".tool-table-wrap").scrollLeft > 0);
    }
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/compare-${width}.png`, fullPage: true });
    }
  }
  await page.goto(
    base +
      comparisonPath([fx.vf.variant.id, fx.second.id, fx.third.id], {
        country: "MX",
        year: 2026,
        currency: "MXN",
      }),
  );
  await page
    .getByRole("heading", { name: "Diferencias y datos documentados", exact: true })
    .waitFor();
  assert.equal(
    await page
      .locator("tr")
      .filter({
        has: page.getByText("Consumo combinado de combustible (L/100 km)", { exact: true }),
      })
      .getAttribute("class"),
    "comparison-not_comparable",
  );
  await audit();
  await page.goto(base + "/calculadoras");
  await page
    .getByText(
      "Completa los supuestos para obtener una estimación. No se calculan importes a partir de datos desconocidos.",
      { exact: true },
    )
    .waitFor();
  const fill = async (values) => {
    for (const [name, value] of Object.entries(values))
      await page.locator(`input[name="${name}"]`).fill(value);
  };
  await fill({
    price: "100",
    down: "0",
    annualRate: "12",
    months: "2",
    financedFee: "0",
    upfrontFee: "0",
  });
  await page.getByRole("button", { name: "Calcular escenario", exact: true }).click();
  await page.getByRole("heading", { name: "Resultado del escenario", exact: true }).waitFor();
  const payment = page
    .locator(".tool-metrics > div")
    .filter({ has: page.getByText("Cuota mensual regular", { exact: true }) });
  assert.ok((await payment.innerText()).includes("50.75"));
  const financeUrl = page.url();
  await page.reload();
  await page.getByRole("heading", { name: "Resultado del escenario", exact: true }).waitFor();
  assert.ok((await page.locator(".tool-metrics").innerText()).includes("50.75"));
  await page.getByText("Ver tabla de amortización", { exact: true }).click();
  await page
    .getByRole("table", { name: "Pagos mensuales redondeados y saldo", exact: true })
    .waitFor();
  await audit();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await audit();
    if (shots) await page.screenshot({ path: `${shots}/finance-${width}.png`, fullPage: true });
  }
  const ownershipValues = {
    tool: "ownership",
    currency: "MXN",
    mode: "fuel",
    purchase: "200000",
    resale: "100000",
    years: "5",
    annualKm: "10000",
    fuelConsumption: "8",
    fuelPrice: "20",
    insurance: "10000",
    maintenance: "5000",
    taxes: "2000",
    parking: "1000",
    oneTime: "1000",
    financingCost: "20000",
  };
  await page.goto(base + toolPath("/calculadoras", ownershipValues));
  await page.getByRole("heading", { name: "Resultado del escenario", exact: true }).waitFor();
  const total = page
    .locator(".tool-metrics > div")
    .filter({ has: page.getByText("Costo neto del horizonte", { exact: true }) });
  assert.ok((await total.innerText()).includes("291,000.00"));
  await audit();
  await page.setViewportSize({ width: 390, height: 1000 });
  await audit();
  if (shots) await page.screenshot({ path: `${shots}/ownership-390.png`, fullPage: true });
  await page.goto(
    base +
      toolPath("/calculadoras", {
        tool: "financing",
        currency: "MXN",
        price: "100",
        down: "101",
        annualRate: "12",
        months: "2",
        financedFee: "0",
        upfrontFee: "0",
      }),
  );
  await page
    .getByRole("alert")
    .filter({ hasText: "El enganche no puede superar el precio" })
    .waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "Resultado del escenario", exact: true }).count(),
    0,
  );
  await audit();
  const source = (await vehicleBoard(db, admin)).sources.find((s) => s.id === fx.vf.source.id);
  await saveVehicleSource(db, admin, {
    id: source.id,
    version: source.lock_version,
    data: { ...fx.vf.sourceData, authorized: false },
    reason: "Revocación de prueba para comprobar comparador sin sustituciones",
  });
  await page.goto(comparisonUrl);
  await page
    .getByRole("alert")
    .filter({ hasText: "Una selección no es una versión pública verificable" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("heading", { name: "Diferencias y datos documentados", exact: true })
      .count(),
    0,
  );
  assert.deepEqual(errors, []);
  assert.ok(financeUrl.includes("annualRate=12"));
  console.log(
    "Reader tools browser passed: real published search, empty/private results, 2–3 vehicle comparison, 0/null/conditions, shareable URL roundtrips, checked financing/TCO, input errors, source revocation and mobile/desktop axe",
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
