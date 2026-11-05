import type { PublishedVehicle } from "../vehicles/visibility.server.ts";
import { specKeys, specDefinitions, priceState, type Evidence } from "../vehicles/model.ts";
import { fold, type ComparisonInput } from "./model.ts";
import { moneyText } from "./calculations.ts";
export interface ComparisonCell {
  text: string;
  known: boolean;
  context: string;
  evidence: Evidence | null;
  reason: string;
}
export interface ComparisonRow {
  key: string;
  label: string;
  status: "equal" | "different" | "different_partial" | "incomplete" | "not_comparable";
  cells: ComparisonCell[];
}
const missing = (reason: string): ComparisonCell => ({
  text: "No disponible",
  known: false,
  context: "",
  evidence: null,
  reason,
});
function row(key: string, label: string, cells: ComparisonCell[]): ComparisonRow {
  const known = cells.filter((c) => c.known),
    contexts = new Set(known.map((c) => fold(c.context))),
    different = new Set(known.map((c) => c.text)).size > 1;
  return {
    key,
    label,
    cells,
    status:
      contexts.size > 1
        ? "not_comparable"
        : known.length < cells.length
          ? different
            ? "different_partial"
            : "incomplete"
          : different
            ? "different"
            : "equal",
  };
}
export function compareVehicles(
  vehicles: PublishedVehicle[],
  scope: ComparisonInput,
  now = new Date(),
): ComparisonRow[] {
  if (vehicles.length < 2 || vehicles.length > 3 || scope.year === null) return [];
  const rows: ComparisonRow[] = [];
  for (const key of specKeys) {
    const def = specDefinitions[key];
    if (!vehicles.some((v) => v.document.specifications.some((s) => s.key === key))) continue;
    const cells = vehicles.map((v) => {
      const s = v.document.specifications.find(
        (s) => s.key === key && s.country === scope.country && s.modelYear === scope.year,
      );
      if (!s || s.value === null)
        return missing(`Sin dato afirmado para ${scope.country} / ${scope.year}.`);
      return {
        text:
          typeof s.value === "boolean"
            ? s.value
              ? "Sí"
              : "No"
            : typeof s.value === "number"
              ? new Intl.NumberFormat("es-MX", { maximumFractionDigits: 6 }).format(s.value)
              : s.value,
        known: true,
        context: s.context,
        evidence: s.evidence,
        reason: "",
      };
    });
    rows.push(row(key, `${def.label}${def.unit ? ` (${def.unit})` : ""}`, cells));
  }
  const equipment = [
    ...new Map(
      vehicles.flatMap((v) => v.document.equipment.map((e) => [fold(e.name), e.name] as const)),
    ).entries(),
  ];
  for (const [key, label] of equipment) {
    rows.push(
      row(
        `equipment:${key}`,
        label,
        vehicles.map((v) => {
          const matches = v.document.equipment.filter(
            (e) =>
              fold(e.name) === key && e.country === scope.country && e.modelYear === scope.year,
          );
          if (matches.length !== 1 || matches[0]!.status === "unknown")
            return missing(
              matches.length > 1
                ? "Hay varias referencias; revisa la ficha."
                : "Equipamiento no documentado para este país/año.",
            );
          const e = matches[0]!;
          return {
            text: {
              standard: "De serie",
              optional: "Opcional",
              not_available: "No ofrecido según fuente",
              unknown: "No disponible",
            }[e.status],
            known: true,
            context: e.notes,
            evidence: e.evidence,
            reason: "",
          };
        }),
      ),
    );
  }
  rows.unshift(
    row(
      "price",
      `Precio documentado vigente (${scope.currency})`,
      vehicles.map((v) => {
        const matches = v.document.prices.filter(
          (p) =>
            p.country === scope.country &&
            p.currency === scope.currency &&
            p.modelYear === scope.year &&
            priceState(p, now) === "current",
        );
        if (matches.length !== 1)
          return missing(
            matches.length > 1
              ? "Hay varias condiciones vigentes; consulta la ficha."
              : "No hay precio vigente confirmado para este país, año y moneda; no se usan precios históricos.",
          );
        const p = matches[0]!;
        return {
          text: moneyText(p.amountMinor!, p.currency),
          known: true,
          context: p.conditions,
          evidence: p.evidence,
          reason: "",
        };
      }),
    ),
  );
  return rows;
}
