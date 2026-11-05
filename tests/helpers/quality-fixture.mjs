import assert from "node:assert/strict";
import { articleDetail } from "../../src/features/cms/service.server.ts";
import {
  runQuality,
  reviewQuality,
  checklistKeys,
} from "../../src/features/quality/service.server.ts";
// Explicit reviewer exercise in isolated tests, not a production bypass or auto-approval path.
export async function approveQualityFixture(db, actor, id) {
  if (!new URL(db.options.connectionString).pathname.endsWith("_test"))
    throw new Error("Quality fixture helper requires an isolated _test database");
  let article = await articleDetail(db, actor, id);
  const report = await runQuality(db, actor, id, { version: article.lock_version });
  assert.deepEqual(
    report.result.findings.filter((f) => f.severity === "error"),
    [],
    "Fixture must satisfy real blocking checks",
  );
  article = await articleDetail(db, actor, id);
  await reviewQuality(db, actor, id, {
    version: article.lock_version,
    runId: report.runId,
    decision: "approve",
    reason:
      "Revisión humana explícita del contenido sintético aislado; no es una verificación externa.",
    acknowledgedAlerts: report.result.findings
      .filter((f) => f.severity === "alert")
      .map((f) => f.id),
    highRiskApproved: report.result.risks.length > 0,
    checklist: Object.fromEntries(checklistKeys.map((k) => [k, true])),
  });
}
export async function approveQualityBrowser(page) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/quality/run") && r.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Ejecutar control de calidad", exact: true }).click(),
  ]);
  assert.equal(response.status(), 200);
  const report = await response.json();
  assert.deepEqual(
    report.result.findings.filter((f) => f.severity === "error"),
    [],
  );
  await page.getByText(/Informe vigente\./).waitFor();
  for (const item of await page.locator(".quality-alerts input[type=checkbox]").all())
    await item.check();
  for (const item of await page.getByRole("checkbox", { name: /^He comprobado:/ }).all())
    await item.check();
  const risk = page.getByRole("checkbox", {
    name: "Apruebo explícitamente el contenido de alto riesgo después de revisar su sustento",
    exact: true,
  });
  if (await risk.count()) await risk.check();
  await page
    .getByLabel("Motivo de calidad y tratamiento de alertas", { exact: true })
    .fill("Revisión humana de fixture aislada, con fuentes y alertas comprobadas en la prueba");
  await page.getByRole("button", { name: "Aprobar control de calidad", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Aprobación humana de calidad registrada" })
    .waitFor();
}
