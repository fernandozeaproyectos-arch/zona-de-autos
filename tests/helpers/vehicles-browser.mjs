import assert from "node:assert/strict";
import { vehicleFixture } from "./vehicle-fixture.mjs";
import * as vehicles from "../../src/features/vehicles/service.server.ts";
import * as cms from "../../src/features/cms/service.server.ts";
import { approveQualityFixture } from "./quality-fixture.mjs";
export async function checkVehiclesBrowser({
  page,
  staff,
  db,
  admin,
  writer,
  reviewer,
  base,
  audit,
  shots,
  articleId,
}) {
  const empty = await page.goto(`${base}/vehiculos`);
  assert.equal(empty.status(), 200);
  await page.getByText("Todavía no hay fichas verificadas publicadas.", { exact: true }).waitFor();
  const fx = await vehicleFixture(db, admin, writer);
  for (const e of [fx.brand, fx.model, fx.generation, fx.variant]) await fx.publish(e.id);
  await cms.addReference(db, admin, "media", {
    url: "https://media.example.test/vehicle-fixture.png",
    alt: "Imagen sintética aislada de prueba",
    license: "Fixture autorizada solo en pruebas",
    attribution: "Fixture original",
    mimeType: "image/png",
  });
  const image = (await cms.references(db, admin)).media.find((m) =>
    m.url.includes("vehicle-fixture"),
  );
  let d = await vehicles.vehicleDetail(db, admin, fx.variant.id);
  await vehicles.saveVehicle(db, admin, {
    id: d.id,
    version: d.lock_version,
    kind: d.kind,
    parentId: d.parent_id,
    slug: d.slug,
    document: {
      ...fx.variantDoc,
      gallery: [
        {
          mediaId: image.id,
          caption: "Fixture de galería; no es un vehículo real",
          evidence: fx.evidence,
        },
      ],
    },
    reason: "Añadir medio autorizado de prueba a la galería",
  });
  await vehicles.reviewVehicle(db, reviewer, d.id, {
    version: (await vehicles.vehicleDetail(db, reviewer, d.id)).lock_version,
    decision: "publish",
    reason: "Verificación independiente de medios sintéticos de prueba",
  });
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfKkAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  await staff.getByRole("button", { name: "Vehículos", exact: true }).click();
  await staff.getByRole("heading", { name: "FIXTURE Versión", exact: true }).waitFor();
  const card = staff
    .locator("li")
    .filter({ has: staff.getByRole("heading", { name: "FIXTURE Versión", exact: true }) });
  await card.getByRole("button", { name: "Editar ficha", exact: true }).click();
  await staff
    .getByLabel("Nombre del vehículo", { exact: true })
    .fill("FIXTURE Versión editada en CMS");
  assert.equal(
    await staff
      .getByRole("button", { name: "Verificar y publicar ficha", exact: true })
      .isDisabled(),
    true,
  );
  await staff
    .getByLabel("Motivo editorial del cambio", { exact: true })
    .fill("Corrección trazable desde interfaz editorial aislada");
  await staff.getByRole("button", { name: "Guardar revisión de vehículo", exact: true }).click();
  await staff.getByRole("status").filter({ hasText: "Revisión guardada" }).waitFor();
  await staff
    .getByLabel("Motivo editorial del cambio", { exact: true })
    .fill("Comprobar que el autor no puede autoaprobarse");
  await staff.getByRole("button", { name: "Verificar y publicar ficha", exact: true }).click();
  await staff.getByRole("alert").filter({ hasText: "Otra persona debe verificar" }).waitFor();
  d = await vehicles.vehicleDetail(db, reviewer, fx.variant.id);
  assert.equal(d.revisions.length, 3);
  await vehicles.reviewVehicle(db, reviewer, d.id, {
    version: d.lock_version,
    decision: "publish",
    reason: "Segunda persona verifica corrección de ficha de prueba",
  });
  let article = await cms.articleDetail(db, admin, articleId);
  await cms.saveArticle(db, admin, articleId, article.lock_version, {
    ...article.revision.document,
    vehicleIds: [fx.variant.id],
  });
  article = await cms.articleDetail(db, admin, articleId);
  await cms.transition(db, admin, articleId, article.lock_version, "requires_verification");
  await approveQualityFixture(db, reviewer, articleId);
  article = await cms.articleDetail(db, reviewer, articleId);
  await cms.transition(db, reviewer, articleId, article.lock_version, "approved");
  article = await cms.articleDetail(db, reviewer, articleId);
  await cms.transition(db, reviewer, articleId, article.lock_version, "published");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const response = await page.goto(`${base}/vehiculos/${fx.variant.id}`);
    assert.equal(response.status(), 200);
    await page.getByRole("heading", { level: 1, name: "FIXTURE Versión editada en CMS" }).waitFor();
    await page.getByText("0 L/100 km", { exact: true }).waitFor();
    await page.getByText(/^Precio histórico · Año modelo:/).waitFor();
    await page.getByText("Vigente según fuente", { exact: false }).waitFor();
    const power = page
      .locator(".vehicle-specs > div")
      .filter({ has: page.getByText("Potencia", { exact: true }) });
    assert.ok((await power.innerText()).includes("No disponible"));
    await page
      .getByRole("img", { name: "Imagen sintética aislada de prueba", exact: true })
      .waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await audit(page);
    if (shots) await page.screenshot({ path: `${shots}/vehicle-${width}.png`, fullPage: true });
  }
  await page.getByRole("link", { name: article.revision.document.title, exact: true }).click();
  await page.getByRole("heading", { name: "Vehículos relacionados", exact: true }).waitFor();
  await page.getByRole("link", { name: "FIXTURE Versión editada en CMS", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "FIXTURE Versión editada en CMS" }).waitFor();
  await staff.getByRole("button", { name: "Volver al catálogo", exact: true }).click();
  await staff.getByRole("button", { name: "Nueva ficha", exact: true }).click();
  await staff.getByLabel("Slug de identidad", { exact: true }).fill("fixture-marca-ui");
  await staff
    .getByLabel("Nombre del vehículo", { exact: true })
    .fill("FIXTURE Marca desde interfaz");
  await staff.getByLabel("Revisión de fuente", { exact: true }).selectOption(fx.source.revisionId);
  await staff
    .getByLabel("Ubicación del dato en la fuente", { exact: true })
    .fill("Tabla de prueba aislada");
  await staff
    .getByLabel("Fecha de observación (hora del navegador)", { exact: true })
    .fill(new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 16));
  await staff
    .getByRole("button", {
      name: "Aplicar evidencia seleccionada a los datos de esta revisión",
      exact: true,
    })
    .click();
  await staff
    .getByLabel("Motivo editorial del cambio", { exact: true })
    .fill("Alta de ficha sintética desde interfaz con evidencia");
  await staff.getByRole("button", { name: "Guardar revisión de vehículo", exact: true }).click();
  await staff.getByRole("status").filter({ hasText: "Revisión guardada" }).waitFor();
  for (const width of [390, 1440]) {
    await staff.setViewportSize({ width, height: 1000 });
    assert.ok(await staff.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await audit(staff);
    if (shots)
      await staff.screenshot({ path: `${shots}/vehicle-cms-${width}.png`, fullPage: true });
  }
  const source = (await vehicles.vehicleBoard(db, admin)).sources.find(
    (s) => s.id === fx.source.id,
  );
  await vehicles.saveVehicleSource(db, admin, {
    id: source.id,
    version: source.lock_version,
    data: { ...fx.sourceData, authorized: false },
    reason: "Revocar evidencia de prueba para verificar retirada pública",
  });
  assert.equal((await page.goto(`${base}/vehiculos/${fx.variant.id}`)).status(), 404);
  await page.getByRole("heading", { name: "Ficha no disponible", exact: true }).waitFor();
  console.log(
    "Vehicles browser passed: empty catalog, structured CMS edit/create, independent review, licensed gallery fixture, null vs zero, current/historical price labels, vehicle ↔ published news links, source revocation 404; 390/1440px axe passed",
  );
}
