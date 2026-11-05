import { z } from "zod";
export const searchTypes = ["all", "articles", "brands", "models", "variants"] as const;
export const searchSchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(2, "Escribe al menos dos caracteres.")
      .max(80, "La búsqueda admite hasta 80 caracteres."),
    type: z
      .enum(searchTypes, { errorMap: () => ({ message: "Elige un tipo de resultado válido." }) })
      .default("all"),
    page: z.coerce
      .number({ invalid_type_error: "La página debe ser numérica." })
      .int("La página debe ser entera.")
      .min(1, "La primera página es 1.")
      .max(25, "Acota la búsqueda; se exploran hasta 25 páginas.")
      .default(1),
  })
  .strict();
export const comparisonSchema = z
  .object({
    ids: z
      .array(z.string().uuid())
      .max(3, "Selecciona un máximo de tres versiones.")
      .refine((ids) => new Set(ids).size === ids.length, "No repitas una versión."),
    country: z.enum(["MX", "CO", "US", "CA", "ES", "AR", "CL", "PE", "BR", "UY", "EC", "CR", "PA"]),
    year: z
      .number({ invalid_type_error: "El año modelo no es válido." })
      .int("El año modelo debe ser entero.")
      .min(1886, "El año mínimo es 1886.")
      .max(2100, "El año máximo es 2100.")
      .nullable(),
    currency: z.enum(["MXN", "COP", "USD", "CAD", "EUR", "ARS", "CLP", "PEN", "BRL", "UYU", "CRC"]),
    q: z.string().trim().max(80),
  })
  .strict();
export type ComparisonInput = z.infer<typeof comparisonSchema>;
export const financeFields = [
  "currency",
  "price",
  "down",
  "annualRate",
  "months",
  "financedFee",
  "upfrontFee",
] as const;
export const ownershipFields = [
  "currency",
  "mode",
  "purchase",
  "resale",
  "years",
  "annualKm",
  "fuelConsumption",
  "fuelPrice",
  "electricConsumption",
  "electricPrice",
  "insurance",
  "maintenance",
  "taxes",
  "parking",
  "oneTime",
  "financingCost",
] as const;
export const calculatorKeys = ["tool", ...new Set([...financeFields, ...ownershipFields])] as const;
export type RawValues = Record<string, string>;
export function rawValues(input: unknown, allowed: readonly string[]) {
  const values: RawValues = {},
    errors: string[] = [];
  if (typeof input !== "object" || input === null || Array.isArray(input))
    return { values, errors: ["Los parámetros no son válidos."] };
  const entries = Object.entries(input);
  if (entries.length > 32) errors.push("Demasiados parámetros.");
  for (const [key, value] of entries) {
    if (!allowed.includes(key)) {
      errors.push("Hay parámetros no reconocidos.");
      continue;
    }
    if (!["string", "number", "boolean"].includes(typeof value) || String(value).length > 256) {
      errors.push(`El parámetro ${key} está repetido o no es válido.`);
      values[key] = "";
    } else values[key] = String(value);
  }
  return { values, errors };
}
// Preserve only allowed query keys; server parsers produce readable validation errors.
export function pickQuery(input: Record<string, unknown>, allowed: readonly string[]) {
  return Object.fromEntries(Object.entries(input).filter(([key]) => allowed.includes(key)));
}
export function toolPath(path: string, values: Record<string, string | number | null | undefined>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    if (v !== undefined && v !== null && String(v) !== "") params.set(k, String(v));
  return path + (params.size ? `?${params}` : "");
}
export const searchPath = (q: string, type = "all", page = 1) =>
  toolPath("/buscar", {
    q,
    type: type === "all" ? undefined : type,
    page: page === 1 ? undefined : page,
  });
export const comparisonPath = (
  ids: string[],
  scope: { country?: string; year?: number | null; currency?: string; q?: string } = {},
) =>
  toolPath("/comparador", {
    ids: ids.join(","),
    country: scope.country ?? "MX",
    year: scope.year,
    currency: scope.currency ?? "MXN",
    q: scope.q,
  });
export function comparisonInput(raw: unknown) {
  const parsed = rawValues(raw, ["ids", "country", "year", "currency", "q"]);
  const v = parsed.values;
  const input = {
    ids: v["ids"] ? v["ids"].split(",") : [],
    country: v["country"] ?? "MX",
    year: v["year"] ? Number(v["year"]) : null,
    currency: v["currency"] ?? "MXN",
    q: v["q"] ?? "",
  };
  const result = comparisonSchema.safeParse(input);
  return {
    values: v,
    errors: [
      ...parsed.errors,
      ...(!result.success ? result.error.issues.map((i) => i.message) : []),
    ],
    input: result.success ? result.data : null,
  };
}
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim();

export const fieldLabels: Record<string, string> = {
  price: "Precio de compra",
  down: "Enganche",
  annualRate: "Tasa nominal anual (%)",
  months: "Plazo en meses",
  financedFee: "Comisiones financiadas",
  upfrontFee: "Comisiones pagadas al inicio",
  purchase: "Precio de compra",
  resale: "Reventa estimada al final",
  years: "Horizonte en años",
  annualKm: "Kilómetros por año",
  fuelConsumption: "Consumo medio (L/100 km)",
  fuelPrice: "Precio por litro",
  electricConsumption: "Consumo eléctrico medio (kWh/100 km)",
  electricPrice: "Precio por kWh",
  insurance: "Seguro anual",
  maintenance: "Mantenimiento anual",
  taxes: "Impuestos anuales",
  parking: "Estacionamiento y peajes anuales",
  oneTime: "Otros gastos únicos de compra",
  financingCost: "Intereses y comisiones dentro del horizonte (sin capital)",
};
