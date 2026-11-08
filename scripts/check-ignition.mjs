import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "light",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  assert.equal((await page.goto(base)).status(), 200);
  await page.waitForFunction(() => {
    const b = document.querySelector(".theme-toggle");
    return b && !b.disabled;
  });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".site-brand img")].length === 2 &&
      [...document.querySelectorAll(".site-brand img")].every(
        (i) => i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === "1",
      ),
  );
  const geometry = await page.evaluate(() => {
    const rect = (s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    const image = document.querySelector(".site-header .site-brand img");
    const c = document.createElement("canvas");
    c.width = image.naturalWidth;
    c.height = image.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(image, 0, 0);
    const black = (s) => {
      x.fillStyle = getComputedStyle(document.querySelector(s)).backgroundColor;
      x.fillRect(0, 0, 1, 1);
      return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const alpha = x.getImageData(0, 0, 1, 1).data[3];
    return {
      logo: rect(".site-header .site-brand"),
      nav: rect("#site-navigation"),
      actions: rect(".header-actions"),
      alpha,
      header: black(".site-header"),
      footer: black(".site-footer"),
    };
  });
  assert.equal(geometry.alpha, 0, "Brand must have actual transparent pixels");
  assert.deepEqual(geometry.header, [0, 0, 0]);
  assert.deepEqual(geometry.footer, [0, 0, 0]);
  assert.ok(
    geometry.logo.right <= geometry.nav.left && geometry.nav.right <= geometry.actions.left,
    "Single-row header ordering",
  );
  assert.ok(
    geometry.nav.top < geometry.logo.bottom && geometry.nav.bottom > geometry.logo.top,
    "Menu shares the logo row",
  );
  await page.getByRole("button", { name: "Modo oscuro", exact: true }).click();
  assert.equal(
    await page.locator(".site-header").evaluate((e) => getComputedStyle(e).backgroundColor),
    "oklch(0 0 0)",
  );
  assert.equal(
    await page.locator(".site-footer").evaluate((e) => getComputedStyle(e).backgroundColor),
    "oklch(0 0 0)",
  );
  await page.getByRole("button", { name: "Modo oscuro", exact: true }).click();
  const passion = page.getByRole("tab", { name: /Pasión/ });
  await passion.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page.getByRole("tab", { name: /Innovación/ }).getAttribute("aria-selected"),
    "true",
  );
  await page.getByRole("heading", { level: 1, name: /El futuro/ }).waitFor();
  await page.keyboard.press("End");
  assert.equal(
    await page.getByRole("link", { name: "Explorar vehículos", exact: true }).getAttribute("href"),
    "/vehiculos",
  );
  await page.keyboard.press("Home");
  await page.getByRole("link", { name: "Buscar", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.equal(
    await dialog.getByRole("searchbox").evaluate((e) => document.activeElement === e),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#command-search").evaluate((e) => e.open), false);
  assert.equal(
    await page
      .getByRole("link", { name: "Buscar", exact: true })
      .evaluate((e) => document.activeElement === e),
    true,
  );
  await page.keyboard.press("Control+k");
  await dialog.waitFor();
  await dialog.getByRole("searchbox").fill("tecnologia");
  assert.deepEqual(
    (
      await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()
    ).violations.map((v) => v.id),
    [],
  );
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/buscar\?q=tecnologia/);
  assert.equal((await page.request.get(page.url())).status(), 200);
  assert.equal(new URL(page.url()).searchParams.get("q"), "tecnologia");
  await page.goto(base);
  await page.waitForFunction(() => {
    const button = document.querySelector(".theme-toggle");
    return button && !button.disabled;
  });
  await page.getByRole("radio", { name: "Calcular", exact: true }).focus();
  await page.keyboard.press("Space");
  await page.getByText("Ajusta un valor para calcular", { exact: true }).waitFor();
  await page.getByLabel(/Tasa nominal anual/).focus();
  await page.keyboard.press("Home");
  await page.waitForFunction(() =>
    document.querySelector(".journey-payment").textContent.includes("6,250.00"),
  );
  const scenario = new URL(
    await page.getByRole("link", { name: /Ver el cálculo completo/ }).getAttribute("href"),
    base,
  );
  assert.equal(scenario.searchParams.get("annualRate"), "0");
  assert.equal(scenario.searchParams.get("price"), "300000");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Calculator overflow at ${width}`,
    );
  }

  await page.locator(".journey-intentions").getByText("Comparar", { exact: true }).click();
  assert.equal(await page.getByRole("radio", { name: "Comparar", exact: true }).isChecked(), true);
  assert.equal(
    await page.getByRole("link", { name: "Abrir el comparador", exact: true }).getAttribute("href"),
    "/comparador",
  );
  await page.getByRole("radio", { name: "Descubrir", exact: true }).focus();
  await page.keyboard.press("Space");
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Tecnología", exact: true })
    .click();
  assert.equal(await page.locator("#tecnologia").evaluate((e) => e.open), true);
  await page.setViewportSize({ width: 768, height: 1000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const headerHeight = await page
    .locator(".site-header")
    .evaluate((e) => e.getBoundingClientRect().height);
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  assert.equal(
    await page.locator(".site-header").evaluate((e) => e.getBoundingClientRect().height),
    headerHeight,
    "Opening the menu keeps the single header bar height",
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log(
    "Ignition passed: transparent loaded logos, fixed black one-row chrome, keyboard hero tabs, native dialog/focus/real search, zero-interest shared scenario and accordion navigation; no page errors.",
  );
} finally {
  await browser.close();
}
