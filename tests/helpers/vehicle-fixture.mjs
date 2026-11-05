import {
  saveVehicleSource,
  saveVehicle,
  vehicleDetail,
  reviewVehicle,
} from "../../src/features/vehicles/service.server.ts";
export async function vehicleFixture(db, admin, writer) {
  if (!new URL(db.options.connectionString).pathname.endsWith("_test"))
    throw new Error("Vehicle fixtures require an isolated _test database");
  const now = new Date().toISOString(),
    day = now.slice(0, 10),
    future = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const sourceData = {
    title: "FIXTURE fuente de vehículos",
    url: "https://vehicles.example.test/document",
    license: "Fixture original de prueba; no catálogo comercial real",
    authorizationNote: "Permiso de prueba sintética solo para este esquema aislado",
    authorized: true,
    checkedAt: now,
    expiresAt: null,
  };
  const source = await saveVehicleSource(db, admin, {
    data: sourceData,
    reason: "Alta de fuente sintética para pruebas aisladas",
  });
  const evidence = {
    sourceRevisionId: source.revisionId,
    locator: "Tabla sintética de prueba",
    observedAt: now,
  };
  const document = (name) => ({
    name,
    nameEvidence: evidence,
    summary: "",
    summaryEvidence: null,
    yearStart: null,
    yearEnd: null,
    yearEvidence: null,
    modelYears: [],
    modelYearsEvidence: null,
    specifications: [],
    equipment: [],
    prices: [],
    gallery: [],
  });
  const brand = await saveVehicle(db, writer, {
    kind: "brand",
    parentId: null,
    slug: "fixture-marca",
    document: document("FIXTURE Marca"),
    reason: "Crear marca ficticia exclusivamente para prueba",
  });
  const model = await saveVehicle(db, writer, {
    kind: "model",
    parentId: brand.id,
    slug: "fixture-modelo",
    document: document("FIXTURE Modelo"),
    reason: "Crear modelo ficticio exclusivamente para prueba",
  });
  const generation = await saveVehicle(db, writer, {
    kind: "generation",
    parentId: model.id,
    slug: "fixture-generacion",
    document: {
      ...document("FIXTURE Generación"),
      yearStart: 2025,
      yearEnd: null,
      yearEvidence: evidence,
    },
    reason: "Crear generación ficticia exclusivamente para prueba",
  });
  const variantDoc = {
    ...document("FIXTURE Versión"),
    modelYears: [2026],
    modelYearsEvidence: evidence,
    specifications: [
      {
        key: "consumptionL100Km",
        value: 0,
        context: "Ciclo sintético de prueba; no representa un vehículo comercial",
        country: "MX",
        modelYear: 2026,
        evidence,
      },
      { key: "powerKw", value: null, context: "", country: "MX", modelYear: 2026, evidence: null },
      {
        key: "abs",
        value: false,
        context: "Fixture sintética",
        country: "MX",
        modelYear: 2026,
        evidence,
      },
    ],
    equipment: [
      {
        name: "Equipo sintético",
        status: "unknown",
        notes: "Sin datos",
        country: "MX",
        modelYear: 2026,
        evidence: null,
      },
    ],
    prices: [
      {
        country: "MX",
        currency: "MXN",
        amountMinor: 12345600,
        modelYear: 2026,
        validFrom: day,
        validUntil: future,
        conditions: "Valor inventado exclusivamente como fixture de prueba, no oferta real",
        evidence,
      },
      {
        country: "MX",
        currency: "MXN",
        amountMinor: 10000000,
        modelYear: 2026,
        validFrom: "2025-01-01",
        validUntil: "2025-01-31",
        conditions: "Precio histórico sintético de prueba",
        evidence,
      },
    ],
    gallery: [],
  };
  const variant = await saveVehicle(db, writer, {
    kind: "variant",
    parentId: generation.id,
    slug: "fixture-version",
    document: variantDoc,
    reason: "Crear versión ficticia exclusivamente para prueba",
  });
  const publish = async (id) =>
    reviewVehicle(db, admin, id, {
      version: (await vehicleDetail(db, admin, id)).lock_version,
      decision: "publish",
      reason: "Revisión humana explícita de fixture aislada; sin verificación externa",
    });
  return {
    source,
    sourceData,
    evidence,
    document,
    brand,
    model,
    generation,
    variant,
    variantDoc,
    publish,
  };
}
