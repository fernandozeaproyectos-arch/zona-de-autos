import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
  args: ["--no-sandbox"],
});
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) mkdirSync(screenshots, { recursive: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [320, 360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const response = await page.goto(base, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "es");
    await page.getByRole("button", { name: "Modo oscuro" }).waitFor();
    // Wait for hydration: theme control responds before testing the rest of the UI.
    await page.getByRole("button", { name: "Modo oscuro" }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    await page.getByRole("button", { name: "Modo oscuro" }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `Overflow at ${width}`,
    );
    const linksValid = await page
      .locator('a[href^="#"]')
      .evaluateAll((links) =>
        links.every((link) => document.getElementById(link.getAttribute("href").slice(1))),
      );
    assert.equal(linksValid, true);
    if (await page.getByRole("button", { name: "Menú", exact: true }).isVisible()) {
      const menu = page.getByRole("button", { name: /Menú/ });
      await menu.click();
      const navigation = page.getByRole("navigation", { name: "Navegación principal" });
      assert.equal(await navigation.getByRole("link").count(), 8);
      await navigation.getByRole("link").first().focus();
      await page.keyboard.press("Escape");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      assert.equal(await menu.evaluate((element) => document.activeElement === element), true);
      await menu.click();
      await navigation.getByRole("link", { name: "Tecnología", exact: true }).click();
      assert.equal(
        await page.getByRole("button", { name: /Menú/ }).getAttribute("aria-expanded"),
        "false",
      );
    }
    await page.getByRole("searchbox").fill("tecnologia");
    await page.getByRole("button", { name: /Buscar/ }).click();
    await page.getByRole("status").filter({ hasText: "1 área encontrada" }).waitFor();
    await page.getByRole("searchbox").fill("zzzz");
    await page.getByRole("button", { name: /Buscar/ }).click();
    await page.getByRole("status").filter({ hasText: "No encontramos" }).waitFor();
    await page.getByRole("searchbox").fill("");
    await page.getByRole("button", { name: /Buscar/ }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const lightAudit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      lightAudit.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((node) => node.target),
      })),
      [],
    );
    if (screenshots)
      await page.screenshot({ path: `${screenshots}/home-${width}-light.png`, fullPage: true });
    await page.getByRole("button", { name: "Modo oscuro" }).click();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `Dark overflow at ${width}`,
    );
    const darkAudit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      darkAudit.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((node) => node.target),
      })),
      [],
    );
    if (screenshots)
      await page.screenshot({ path: `${screenshots}/home-${width}-dark.png`, fullPage: true });
    await page.getByRole("button", { name: "Modo oscuro" }).click();
    console.log(
      `Verified ${width}px: navigation, search, themes, persistence, anchors and overflow`,
    );
  }
  const missing = await page.goto(`${base}/ruta-que-no-existe`, { waitUntil: "domcontentloaded" });
  assert.equal(missing.status(), 404);
  await page.getByRole("heading", { name: "Page not found" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("GET / 200; unknown route 404; no page errors");
} finally {
  await browser.close();
}
