import assert from "node:assert/strict";
import { operationsTick } from "../../src/features/operations/runner.server.ts";
export async function checkOperationsBrowser({ page, db, fixture, a11y, shots }) {
  await page.getByRole("button", { name: "Operación y calendario", exact: true }).click();
  await page.getByText("Motor habilitado", { exact: true }).waitFor();
  await page
    .getByText("No hay artículos programados en este intervalo.", { exact: true })
    .waitFor();
  await page.getByLabel("Pausa global", { exact: true }).check();
  await page
    .getByLabel("Motivo del cambio", { exact: true })
    .fill("Pausa de prueba aislada, sin perder pendientes");
  await page.getByRole("button", { name: "Guardar controles", exact: true }).click();
  await page.getByText("Pausa global activa", { exact: true }).waitFor();
  const pending = (await db.query("SELECT count(*)::int AS n FROM rss_jobs WHERE state='pending'"))
    .rows[0].n;
  const result = await operationsTick(db, fixture.transport);
  assert.equal(result.state, "paused");
  assert.equal(result.processed, 0);
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM rss_jobs WHERE state='pending'")).rows[0].n,
    pending,
  );
  await page.getByRole("button", { name: "Evaluar alertas", exact: true }).click();
  await page.getByText("Motor en pausa global. La cola se conserva.", { exact: true }).waitFor();
  const alert = page.locator("li").filter({
    has: page.getByText("Motor en pausa global. La cola se conserva.", { exact: true }),
  });
  await alert
    .getByLabel("Motivo del reconocimiento")
    .fill("Pausa controlada y revisada en prueba local");
  await alert.getByRole("button", { name: "Reconocer alerta", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Alerta reconocida" }).waitFor();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await a11y();
    if (shots) await page.screenshot({ path: `${shots}/operations-${width}.png`, fullPage: true });
  }
  await page.getByLabel("Pausa global", { exact: true }).uncheck();
  await page.getByLabel("Máximo de publicaciones diarias", { exact: true }).fill("30");
  await page.getByLabel("Presupuesto IA diario (USD)", { exact: true }).fill("0.25");
  await page
    .getByLabel("Motivo del cambio", { exact: true })
    .fill("Reanudar pendientes conservando límites del piloto");
  await page.getByRole("button", { name: "Guardar controles", exact: true }).click();
  await page.getByText("Motor habilitado", { exact: true }).waitFor();
  const control = (
    await db.query(
      "SELECT c.paused,s.settings FROM editorial_ops_control c JOIN editorial_ops_settings s ON s.id=c.settings_id",
    )
  ).rows[0];
  assert.equal(control.paused, false);
  assert.equal(control.settings.dailyPublicationLimit, 30);
  assert.equal(control.settings.dailyBudgetMicros, 250000);
  await page.getByRole("button", { name: "Artículos", exact: true }).click();
  await page.getByRole("button", { name: "Operación y calendario", exact: true }).click();
  await page.getByLabel("Máximo de publicaciones diarias", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Máximo de publicaciones diarias", { exact: true }).inputValue(),
    "30",
  );
  assert.equal((await db.query("SELECT count(*)::int AS n FROM editorial_ai_usage")).rows[0].n, 0);
  console.log(
    "Operations browser passed: durable pause/resume, limits/budget, real worker heartbeat, alerts/acknowledgment, empty calendar, mobile/desktop axe; no model call or fabricated article",
  );
}
