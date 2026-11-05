import assert from "node:assert/strict";
export async function checkEventsBrowser({ page, db, fixture, a11y, shots }) {
  const category = (await db.query("SELECT id FROM cms_terms WHERE slug='noticias'")).rows[0].id;
  await db.query("UPDATE rss_jobs SET available_at=now()+interval '1 day' WHERE state='pending'");
  for (const host of ["events-ui-a", "events-ui-b"]) {
    const input = {
      url: `https://${host}.example.test/events`,
      medium: `FIXTURE ${host}`,
      kind: "other",
      language: "es",
      country: "MX",
      categoryId: category,
      license: "Fixture local only",
      authorizationNote: "Fixture authorized only for isolated UI test",
      authorized: true,
      allowSummaries: false,
      summaryLimit: 0,
      trust: 80,
      state: "active",
      frequencyMinutes: 30,
      priority: 50,
    };
    const id = await page.evaluate(async (input) => {
      const response = await fetch("/api/cms/rss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error("Fixture source registration failed");
      return (await response.json()).id;
    }, input);
    await page.evaluate(async (id) => {
      const r = await fetch(`/api/cms/rss/${id}/poll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw new Error("Fixture enqueue failed");
    }, id);
    const { workOne } = await import("../../src/features/rss/worker.server.ts");
    await workOne(db, fixture.transport);
  }
  await page.getByRole("button", { name: "Acontecimientos", exact: true }).click();
  await page.getByRole("button", { name: "Analizar y puntuar", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Análisis completado: 2 acontecimientos, 3 elementos." })
    .waitFor();
  const cards = () => page.locator("li.cms-panel");
  assert.equal(await cards().count(), 2);
  const toyota = cards().filter({
    has: page.getByRole("heading", {
      level: 3,
      name: /^Toyota Corolla .*México 2026 FIXTURE$/,
      exact: true,
    }),
  });
  await toyota.getByText("Por qué se priorizó o descartó", { exact: true }).click();
  await toyota.getByText("Mención explícita de México", { exact: true }).waitFor();
  await toyota
    .getByLabel("Motivo editorial", { exact: true })
    .fill("Separar evento para revisión de fixture");
  await toyota.getByRole("button", { name: "Mover este elemento", exact: true }).last().click();
  await page.waitForFunction(() => document.querySelectorAll("li.cms-panel > h3").length === 3);
  await page.getByRole("button", { name: "Analizar y puntuar", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Análisis completado: 3 acontecimientos, 3 elementos." })
    .waitFor();
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM editorial_event_members WHERE manual_lock"))
      .rows[0].n,
    2,
  );
  const ford = cards().filter({
    has: page.getByRole("heading", {
      level: 3,
      name: "Ford Mustang recall seguridad 2026 FIXTURE",
      exact: true,
    }),
  });
  await ford
    .getByLabel("Motivo editorial", { exact: true })
    .fill("Descartada por decisión editorial de prueba");
  await ford.getByLabel("Decisión editorial", { exact: true }).selectOption("discarded");
  await ford.getByRole("button", { name: "Guardar decisión", exact: true }).click();
  await ford
    .getByText("Decisión manual: Descartada por decisión editorial de prueba", { exact: true })
    .waitFor();
  await page.getByText("Configurar puntuaciones y agrupación", { exact: true }).click();
  await page.getByLabel("Priorizar desde", { exact: true }).fill("99");
  await page
    .getByLabel("Motivo de la política", { exact: true })
    .fill("Umbral de prueba auditable");
  await page.getByRole("button", { name: "Guardar política", exact: true }).click();
  await page
    .getByText("Política 2: pesos que suman 100", { exact: true })
    .waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Analizar y puntuar", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Análisis completado" }).waitFor();
  await ford.getByRole("button", { name: "Ver historial de puntuaciones", exact: true }).click();
  await ford.getByText("Últimas 50 puntuaciones auditadas", { exact: true }).waitFor();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await a11y();
    if (shots) await page.screenshot({ path: `${shots}/events-${width}.png`, fullPage: true });
  }
  assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
  console.log(
    "Events browser passed: multi-source clustering, explanations, protected manual split, editorial discard, configurable policy and score history; mobile/desktop axe passed",
  );
}
