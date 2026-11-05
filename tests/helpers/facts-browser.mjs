import assert from "node:assert/strict";
export async function checkFactsBrowser({ page, db, a11y, shots }) {
  const board = await page.evaluate(async () => await (await fetch("/api/cms/events")).json());
  const launch = board.events.find((e) => e.title.startsWith("Toyota")),
    safety = board.events.find((e) => e.title.startsWith("Ford"));
  assert.ok(launch && safety);
  await page.getByRole("button", { name: "Fichas factuales", exact: true }).click();
  await page.getByLabel("Acontecimiento de la ficha", { exact: true }).selectOption(launch.id);
  await page.getByRole("button", { name: "Crear o actualizar ficha", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Ficha sincronizada" }).waitFor();
  await page.getByText("Abstención: no redactar automáticamente", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Registrar documento manual", exact: true }).click();
  await page
    .getByLabel("Nombre de la fuente", { exact: true })
    .fill("Documento oficial de fixture");
  await page
    .getByLabel("URL de la evidencia", { exact: true })
    .fill("https://fixture.example.test/spec-ui");
  await page.getByLabel("Tipo documental", { exact: true }).selectOption("specification");
  await page
    .getByLabel("Fragmento permitido (máximo 600 caracteres)", { exact: true })
    .fill("Modelo fixture: potencia 140 kW.");
  await page
    .getByLabel("He comprobado el permiso para utilizar esta evidencia", { exact: true })
    .check();
  await page
    .getByLabel("Evidencia de derechos y límites", { exact: true })
    .fill("Fixture local autorizada para la prueba; no es un documento externo real");
  await page
    .getByLabel("URL de términos o autorización", { exact: true })
    .fill("https://fixture.example.test/terms");
  await page
    .getByLabel("Permiso válido hasta (ISO con zona)", { exact: true })
    .fill(new Date(Date.now() + 86400000).toISOString());
  await page.getByRole("button", { name: "Registrar comprobación de ahora", exact: true }).click();
  await page
    .getByLabel("He comprobado que es un documento oficial primario", { exact: true })
    .check();
  await page
    .getByLabel("Cómo se comprobó la autoría oficial", { exact: true })
    .fill("Autoría oficial solo en la fixture aislada, comprobada por el revisor de prueba");
  await page.getByRole("button", { name: "Guardar evidencia", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Evidencia guardada" }).waitFor();
  const addFigure = async (value) => {
    await page.getByText("Añadir afirmación pendiente", { exact: true }).click();
    await page.getByLabel("Clase de afirmación", { exact: true }).selectOption("figure");
    await page.getByLabel("Sujeto", { exact: true }).fill("Toyota Corolla fixture");
    await page.getByLabel("Propiedad o hecho concreto", { exact: true }).fill("potencia");
    await page
      .getByLabel("Ámbito: fecha, versión, mercado o contexto", { exact: true })
      .fill("MX 2026");
    await page.getByLabel("Valor declarado", { exact: true }).fill(value);
    await page.getByLabel("Unidad (obligatoria para cifras)", { exact: true }).fill("kW");
    await page
      .getByLabel("Afirmación en palabras propias", { exact: true })
      .fill(`El modelo declara una potencia de ${value} kW.`);
    await page.getByRole("checkbox", { name: /^Documento oficial de fixture/ }).check();
    await page.getByRole("button", { name: "Registrar afirmación pendiente", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Afirmación pendiente registrada" }).waitFor();
  };
  await addFigure("140");
  const claimCard = (value) =>
    page
      .locator("li")
      .filter({
        has: page.getByText(`Cifra: El modelo declara una potencia de ${value} kW.`, {
          exact: true,
        }),
      })
      .last();
  await claimCard("140")
    .getByLabel(/^Motivo de revisión /)
    .fill("Cifra y unidad comprobadas en el fragmento oficial de fixture");
  await claimCard("140").getByRole("button", { name: "Verificar afirmación", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Revisión humana registrada" }).waitFor();
  await page.getByText("Ficha apta para preparar datos de redacción", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Comprobar permiso de redacción", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Datos factuales preparados" }).waitFor();
  await addFigure("150");
  await page.getByText(/Valores o unidades incompatibles para Toyota Corolla fixture/).waitFor();
  await page.getByRole("button", { name: "Comprobar permiso de redacción", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Abstención" }).waitFor();
  await claimCard("150")
    .getByLabel(/^Motivo de revisión /)
    .fill("Se rechaza la cifra sin evidencia; el documento indica 140 kW");
  await claimCard("150").getByRole("button", { name: "Rechazar afirmación", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Afirmación rechazada" }).waitFor();
  await page.getByText("Ficha apta para preparar datos de redacción", { exact: true }).waitFor();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await a11y();
    if (shots) await page.screenshot({ path: `${shots}/facts-${width}.png`, fullPage: true });
  }
  await page.getByLabel("Acontecimiento de la ficha", { exact: true }).selectOption(safety.id);
  await page.getByRole("button", { name: "Crear o actualizar ficha", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Ficha sincronizada" }).waitFor();
  await page.getByText(/Revisión humana sensible:.*retiros/).waitFor();
  await page
    .getByLabel("Conclusión de revisión sensible", { exact: true })
    .fill("Revisión humana de fixture sin datos suficientes para redactar");
  await page.getByRole("button", { name: "Registrar revisión sensible", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Revisión sensible registrada" }).waitFor();
  await page.getByText("Abstención: no redactar automáticamente", { exact: true }).waitFor();
  await a11y();
  assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
  console.log(
    "Factual browser passed: manual evidence, pending/verified claims, source links, conflict abstention, reasoned rejection and sensitive review without bypass; mobile/desktop axe passed",
  );
}
