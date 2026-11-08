import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { resolve, sep, extname } from "node:path";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import pg from "pg";
import { bootstrap, login } from "../src/features/cms/auth.server.ts";
import * as cms from "../src/features/cms/service.server.ts";
import { seoFixture } from "../tests/helpers/seo-fixture.mjs";
const port = Number(process.env.BUILT_TEST_PORT ?? 5186),
  base = `http://127.0.0.1:${port}`;
if (process.argv.includes("--serve")) {
  const connection = process.env.CMS_DATABASE_URL;
  if (
    process.env.APP_ENV !== "development" ||
    !connection ||
    !new URL(connection).pathname.endsWith("_test")
  )
    throw new Error("Built test server only accepts development _test database");
  const app = (await import("../.output/server/index.mjs")).default,
    publicRoot = resolve(".output/public");
  const asset = async (request) => {
    const p = resolve(publicRoot, "." + new URL(request.url).pathname);
    if (!p.startsWith(publicRoot + sep)) return new Response(null, { status: 404 });
    try {
      return new Response(readFileSync(p), {
        headers: {
          "Content-Type":
            {
              ".js": "text/javascript",
              ".css": "text/css",
              ".png": "image/png",
              ".webp": "image/webp",
              ".ico": "image/x-icon",
              ".svg": "image/svg+xml",
            }[extname(p)] ?? "application/octet-stream",
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
  createServer(async (req, res) => {
    try {
      const request = new Request(base + req.url, {
        method: req.method,
        headers: req.headers,
        ...(!["GET", "HEAD"].includes(req.method)
          ? { body: Readable.toWeb(req), duplex: "half" }
          : {}),
      });
      const response = await app.fetch(
        request,
        { ASSETS: { fetch: asset } },
        { waitUntil: (p) => void p.catch(() => {}) },
      );
      res.statusCode = response.status;
      response.headers.forEach((v, k) => {
        if (k !== "set-cookie") res.setHeader(k, v);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader("set-cookie", cookies);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.statusCode = 500;
      res.end("Built candidate unavailable");
    }
  }).listen(port, "127.0.0.1");
  await new Promise(() => {});
} else {
  const connection = process.env.CMS_TEST_DATABASE_URL;
  if (!connection || !new URL(connection).pathname.endsWith("_test"))
    throw new Error("Isolated _test database required");
  const schema = `built_test_${randomBytes(8).toString("hex")}`,
    url = new URL(connection);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const control = new pg.Pool({ connectionString: connection }),
    db = new pg.Pool({ connectionString: url.href }),
    password = randomBytes(24).toString("hex");
  let created = false,
    server,
    browser;
  try {
    await control.query(`CREATE SCHEMA ${schema}`);
    created = true;
    for (const f of readdirSync(new URL("../database/migrations/", import.meta.url))
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.query(readFileSync(new URL(`../database/migrations/${f}`, import.meta.url), "utf8"));
    await bootstrap(db, "admin@example.test", "Built fixture admin", password);
    const admin = (await login(db, "admin@example.test", password)).actor;
    await cms.createUser(db, admin, {
      email: "writer@example.test",
      name: "Built fixture writer",
      password,
      role: "redactor",
    });
    const writer = (await login(db, "writer@example.test", password)).actor,
      sf = await seoFixture(db, admin, writer);
    const id = await sf.create("built-candidate", {
      title: "Candidato compilado original de prueba",
    });
    await sf.publish(id);
    server = spawn(process.execPath, [import.meta.filename, "--serve"], {
      env: {
        ...process.env,
        APP_ENV: "development",
        CMS_DATABASE_URL: url.href,
        SEO_INDEXING_ENABLED: "false",
      },
      stdio: "ignore",
    });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error("Built worker failed to boot");
      try {
        if ((await fetch(base + "/robots.txt")).status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready);
    assert.equal(
      (await fetch(base + "/")).status,
      200,
      "Public homepage must render without optional Supabase configuration",
    );
    assert.equal((await fetch(base + "/api/cms/session")).status, 401);
    assert.match(await (await fetch(base + "/robots.txt")).text(), /Disallow: \//);
    const require = createRequire(import.meta.url),
      { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright"),
      AxeBuilder = require(process.env.AXE_PLAYWRIGHT_MODULE ?? "@axe-core/playwright").default;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      headless: true,
      args: ["--no-sandbox"],
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 1000 },
      timezoneId: "America/Bogota",
    });
    await context.route("https://zona-de-autos.lovable.app/**", (r) => r.abort());
    await context.route("https://media.example.test/**", (r) => r.abort());
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let response = await page.goto(base + "/articulos/built-candidate");
    assert.equal(response.status(), 200);
    await page
      .getByRole("heading", { name: "Candidato compilado original de prueba", exact: true })
      .waitFor();
    const css = await page.locator('link[rel="stylesheet"]').first().getAttribute("href");
    assert.equal((await fetch(new URL(css, base))).status, 200);
    await page.getByRole("button", { name: "Modo oscuro", exact: true }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    await page.getByRole("button", { name: "Modo oscuro", exact: true }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      assert.deepEqual(
        r.violations.map((v) => v.id),
        [],
      );
      if (process.env.SCREENSHOT_DIR) {
        mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/built-${width}.png`,
          fullPage: true,
        });
      }
    }
    await page.goto(base + "/admin");
    await page.getByLabel("Correo", { exact: true }).fill("admin@example.test");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar al CMS", exact: true }).click();
    await page.getByRole("button", { name: "Monetización y analítica", exact: true }).waitFor();
    response = await page.goto(base + "/unknown-built-candidate");
    assert.equal(response.status(), 404);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        state: "passed",
        scope: "Built Cloudflare-preset fetch handler in local Node adapter, not deployed hosting",
        checks: [
          "actual hashed CSS/JS assets and hydration",
          "published PostgreSQL article SSR",
          "real CMS authentication/authorization",
          "robots closed and unknown route 404",
          "390/1440 axe and no horizontal overflow",
        ],
        production: false,
      }),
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
}
