import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8")
    .replace(/^@import .*;$/gm, "")
    .replace(/^@source .*;$/gm, "");
  await page.setContent(`<style>${css}</style><div id="sample"></div>`);
  for (const dark of [false, true]) {
    const ratios = await page.evaluate((dark) => {
      document.documentElement.classList.toggle("dark", dark);
      const style = getComputedStyle(document.documentElement);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d");
      const luminance = (variable) => {
        ctx.fillStyle = style.getPropertyValue(variable).trim();
        ctx.fillRect(0, 0, 1, 1);
        const linear = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
          const channel = value / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      };
      return [
        ["body", "--foreground", "--background"],
        ["muted text", "--muted-foreground", "--background"],
        ["muted panel text", "--muted-foreground", "--muted"],
        ["red text", "--brand-signal", "--background"],
        ["button text", "--primary-foreground", "--primary"],
        ["black chrome", "--chrome-text", "--chrome"],
        ["cinematic action", "--chrome-text", "--ignition-red"],
      ].map(([name, foreground, background]) => {
        const a = luminance(foreground),
          b = luminance(background);
        return { name, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
    }, dark);
    for (const { name, ratio } of ratios) {
      assert.ok(ratio >= 4.5, `${dark ? "dark" : "light"} ${name}: ${ratio}`);
      console.log(`${dark ? "dark" : "light"} ${name}: ${ratio.toFixed(2)}:1`);
    }
  }
  console.log("Token contrast passed; this does not validate rendered React UI or mobile layout.");
} finally {
  await browser.close();
}
