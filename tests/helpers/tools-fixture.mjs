import { vehicleFixture } from "./vehicle-fixture.mjs";
import { saveVehicle } from "../../src/features/vehicles/service.server.ts";
import { seoFixture } from "./seo-fixture.mjs";
export async function toolsFixture(db, admin, writer) {
  if (!new URL(db.options.connectionString).pathname.endsWith("_test"))
    throw new Error("Tool fixtures require an isolated _test database");
  const vf = await vehicleFixture(db, admin, writer);
  const secondDoc = {
    ...vf.variantDoc,
    name: "FIXTURE Versión Dos",
    specifications: vf.variantDoc.specifications.map((s) => ({
      ...s,
      value: s.key === "powerKw" ? 120 : s.key === "consumptionL100Km" ? 5 : true,
      evidence: vf.evidence,
    })),
    equipment: vf.variantDoc.equipment.map((e) => ({
      ...e,
      status: "standard",
      evidence: vf.evidence,
    })),
    prices: vf.variantDoc.prices.map((p) => ({ ...p, amountMinor: p.amountMinor + 1000000 })),
  };
  const second = await saveVehicle(db, writer, {
    kind: "variant",
    parentId: vf.generation.id,
    slug: "fixture-dos",
    document: secondDoc,
    reason: "Crear segunda versión sintética para comparación aislada",
  });
  const thirdDoc = {
    ...secondDoc,
    name: "FIXTURE Versión Tres",
    specifications: secondDoc.specifications.map((s) =>
      s.key === "consumptionL100Km"
        ? { ...s, value: 7, context: "Otro ciclo sintético incompatible" }
        : s,
    ),
    prices: secondDoc.prices.map((p) => ({ ...p, currency: "USD" })),
  };
  const third = await saveVehicle(db, writer, {
    kind: "variant",
    parentId: vf.generation.id,
    slug: "fixture-tres",
    document: thirdDoc,
    reason: "Crear tercera versión sintética con condiciones distintas",
  });
  for (const e of [vf.brand, vf.model, vf.generation, vf.variant, second, third])
    await vf.publish(e.id);
  const sf = await seoFixture(db, admin, writer);
  const article = await sf.create("herramientas-articulo", {
    title: "Lectura pública para herramientas",
    blocks: [
      {
        type: "paragraph",
        text: "Magnetismo documental, un término exclusivo para comprobar búsquedas de cuerpo en pruebas aisladas.",
      },
    ],
  });
  const related = await sf.create("herramientas-entidad", { vehicleIds: [vf.variant.id] });
  const draft = await sf.create("herramientas-privado", {
    title: "PRIVATE_SEARCH_CANARY",
    blocks: [{ type: "paragraph", text: "PRIVATE_SEARCH_CANARY" }],
  });
  await sf.publish(article);
  await sf.publish(related);
  return { vf, sf, second, third, article, related, draft, secondDoc, thirdDoc };
}
