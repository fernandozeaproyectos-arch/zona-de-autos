import assert from "node:assert/strict";
export async function checkGlossaryBrowser({ page, db, a11y, shots }) {
  await page.getByRole("button", { name: "Glosario editorial", exact: true }).click();
  await page.getByRole("button", { name: "Crear término", exact: true }).click();
  await page.getByLabel("Lema", { exact: true }).fill("sin embargo");
  await page
    .getByLabel("Definición", { exact: true })
    .fill("Conector de contraste original de fixture para revisión.");
  await page
    .getByLabel("Ejemplos válidos (uno por línea)", { exact: true })
    .fill("es pequeño; sin embargo, ofrece espacio.");
  await page.getByRole("button", { name: "Añadir alternativa", exact: true }).click();
  await page.getByLabel("Alternativa 1", { exact: true }).fill("no obstante");
  await page
    .getByLabel("Justificación de alternativa 1", { exact: true })
    .fill("Contraste equivalente solo en el contexto revisado de fixture.");
  await page
    .getByLabel("Motivo del cambio", { exact: true })
    .fill("Creación de término original para prueba aislada");
  await page.getByRole("button", { name: "Guardar borrador del término", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Borrador guardado" }).waitFor();
  const review = async () => {
    await page
      .getByLabel("Motivo de la decisión", { exact: true })
      .fill("Revisión contextual y semántica de fixture");
    await page.getByRole("button", { name: "Enviar a revisión", exact: true }).click();
    await page.getByRole("button", { name: "Aprobar revisión", exact: true }).waitFor();
    await page
      .getByLabel("Motivo de la decisión", { exact: true })
      .fill("Aprobación humana de la revisión de fixture");
    await page.getByRole("button", { name: "Aprobar revisión", exact: true }).click();
    await page.getByRole("button", { name: "Retirar término activo", exact: true }).waitFor();
    await page.waitForFunction(
      () =>
        document.body.innerText.includes("Revisión 1 · Aprobada") ||
        document.body.innerText.includes("Revisión 2 · Aprobada"),
    );
  };
  await review();
  await page
    .getByText("Consultar variedad contextual sin modificar texto", { exact: true })
    .click();
  await page
    .getByLabel("Texto para consultar", { exact: true })
    .fill("es pequeño; sin embargo, ofrece espacio.");
  await page.getByLabel("Origen del texto", { exact: true }).selectOption("own_draft");
  const analyze = async (text) => {
    await page.getByLabel("Texto para consultar", { exact: true }).fill(text);
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith("/api/cms/glossary/advice") && r.request().method() === "POST",
      ),
      page.getByRole("button", { name: "Consultar glosario aprobado", exact: true }).click(),
    ]);
    assert.equal(response.status(), 200);
    const result = await response.json();
    assert.equal(result.text, text);
    assert.equal(result.changed, false);
    return result;
  };
  assert.equal(
    (await analyze("sin embargo, ofrece espacio.")).suggestions[0].alternative,
    "no obstante",
  );
  assert.equal((await analyze("dijo «sin embargo» y conservó 140 kW.")).suggestions.length, 0);
  await page.getByRole("button", { name: "Editar entrada seleccionada", exact: true }).click();
  await page
    .getByLabel("Definición", { exact: true })
    .fill("Conector contrastivo revisado de fixture, no causal.");
  await page.getByLabel("Alternativa 1", { exact: true }).fill("aun así");
  await page
    .getByLabel("Motivo del cambio", { exact: true })
    .fill("Proponer segunda variante contextual para revisión");
  await page.getByRole("button", { name: "Guardar borrador del término", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Borrador guardado" }).waitFor();
  assert.equal(
    (await analyze("sin embargo, ofrece espacio.")).suggestions[0].alternative,
    "no obstante",
  );
  await review();
  assert.equal(
    (await analyze("sin embargo, ofrece espacio.")).suggestions[0].alternative,
    "aun así",
  );
  await page.getByText("Historial de versiones y decisiones", { exact: true }).click();
  await page.getByText("Versión 1", { exact: true }).waitFor();
  await page.getByText("Versión 2", { exact: true }).waitFor();
  await page.getByLabel("Buscar lema, definición o sinónimo", { exact: true }).fill("asi");
  const [search] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/cms/glossary?q=asi") && r.request().method() === "GET",
    ),
    page.getByRole("button", { name: "Buscar términos", exact: true }).click(),
  ]);
  assert.equal((await search.json()).total, 1);
  await page.getByText("Importar diccionario con revisión", { exact: true }).click();
  const payload = {
    schemaVersion: 1,
    source: {
      label: "Diccionario original de fixture",
      license: "Contenido original de prueba",
      authorizationNote: "Autorizado solo para la prueba aislada, no importación externa",
    },
    terms: [
      {
        lemma: "además",
        definition: "Conector de adición de información.",
        category: "connectors",
        meaning: "addition",
        synonyms: [],
        examples: ["además, incorpora otra función."],
        forbiddenContexts: [],
        technicalLevel: "basic",
        region: "MX",
        protected: false,
      },
    ],
  };
  await page
    .getByLabel("Contenido del diccionario", { exact: true })
    .fill(JSON.stringify(payload, null, 2));
  await page.getByRole("button", { name: "Validar diccionario", exact: true }).click();
  await page.getByText(/1 términos válidos.*0 creados/).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Importar como pendientes", exact: true }).isDisabled(),
    true,
  );
  await page
    .getByLabel("He comprobado los derechos de importación y la procedencia declarada", {
      exact: true,
    })
    .check();
  await page.getByRole("button", { name: "Importar como pendientes", exact: true }).click();
  await page.getByText(/1 términos válidos.*1 creados/).waitFor();
  assert.equal(
    (
      await db.query(
        "SELECT state,approved_revision_id FROM editorial_glossary_records WHERE record_key='además|connectors|MX'",
      )
    ).rows[0].state,
    "pending_review",
  );
  await page.getByText("Guía de estilo vigente y auditable", { exact: true }).click();
  await page.getByText("No modificar citas literalmente atribuidas.", { exact: true }).waitFor();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await a11y();
    if (shots) await page.screenshot({ path: `${shots}/glossary-${width}.png`, fullPage: true });
  }
  assert.equal((await db.query("SELECT count(*)::int AS n FROM cms_articles")).rows[0].n, 0);
  console.log(
    "Glossary browser passed: search, term edit/review, approved revision isolation, protected quotes and units, immutable history, pending import with rights and active style guide; mobile/desktop axe passed",
  );
}
