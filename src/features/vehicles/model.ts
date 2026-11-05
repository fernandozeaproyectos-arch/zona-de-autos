import { seoMetadataSchema } from "../seo/model.ts";
import { z } from "zod";
export const kinds = ["brand", "model", "generation", "variant"] as const;
export type VehicleKind = (typeof kinds)[number];
export const kindLabels: Record<VehicleKind, string> = {
  brand: "Marca",
  model: "Modelo",
  generation: "Generación",
  variant: "Versión",
};
export const countries = [
  "MX",
  "CO",
  "US",
  "CA",
  "ES",
  "AR",
  "CL",
  "PE",
  "BR",
  "UY",
  "EC",
  "CR",
  "PA",
] as const;
export const currencies = [
  "MXN",
  "COP",
  "USD",
  "CAD",
  "EUR",
  "ARS",
  "CLP",
  "PEN",
  "BRL",
  "UYU",
  "CRC",
] as const;
const https = z
  .string()
  .url()
  .max(2048)
  .refine((v) => {
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      ![...u.searchParams.keys()].some((k) =>
        /^(token|access_token|api_key|apikey|secret|password|signature)$/i.test(k),
      )
    );
  }, "Se requiere HTTPS sin credenciales.");
export const sourceSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    url: https,
    license: z.string().trim().min(1).max(1000),
    authorizationNote: z.string().trim().max(2000),
    authorized: z.boolean(),
    checkedAt: z.string().datetime().nullable(),
    expiresAt: z.string().datetime().nullable(),
  })
  .strict()
  .superRefine((s, c) => {
    if (s.authorized && (!s.authorizationNote || !s.checkedAt))
      c.addIssue({
        code: "custom",
        message: "Autorizar requiere evidencia y fecha de comprobación.",
      });
    if (s.checkedAt && Date.parse(s.checkedAt) > Date.now() + 60000)
      c.addIssue({ code: "custom", message: "Comprobación futura no permitida." });
    if (s.expiresAt && s.checkedAt && Date.parse(s.expiresAt) <= Date.parse(s.checkedAt))
      c.addIssue({
        code: "custom",
        message: "La expiración debe ser posterior a la comprobación.",
      });
  });
export type VehicleSource = z.infer<typeof sourceSchema>;
export const evidenceSchema = z
  .object({
    sourceRevisionId: z.string().uuid(),
    locator: z.string().trim().min(1).max(250),
    observedAt: z
      .string()
      .datetime()
      .refine((v) => Date.parse(v) <= Date.now() + 60000, "La observación no puede ser futura."),
  })
  .strict();
export type Evidence = z.infer<typeof evidenceSchema>;
export const specDefinitions = {
  powerKw: { label: "Potencia", unit: "kW", group: "Desempeño", type: "number", max: 10000 },
  torqueNm: { label: "Torque", unit: "Nm", group: "Desempeño", type: "number", max: 100000 },
  accelerationSeconds: {
    label: "Aceleración 0–100 km/h",
    unit: "s",
    group: "Desempeño",
    type: "number",
    max: 300,
  },
  topSpeedKmh: {
    label: "Velocidad máxima",
    unit: "km/h",
    group: "Desempeño",
    type: "number",
    max: 1500,
  },
  consumptionL100Km: {
    label: "Consumo combinado de combustible",
    unit: "L/100 km",
    group: "Consumo",
    type: "number",
    max: 1000,
  },
  consumptionKwh100Km: {
    label: "Consumo combinado eléctrico",
    unit: "kWh/100 km",
    group: "Consumo",
    type: "number",
    max: 1000,
  },
  rangeKm: { label: "Autonomía", unit: "km", group: "Consumo", type: "number", max: 10000 },
  batteryKwh: {
    label: "Capacidad de batería",
    unit: "kWh",
    group: "Especificaciones",
    type: "number",
    max: 10000,
  },
  lengthMm: { label: "Largo", unit: "mm", group: "Especificaciones", type: "number", max: 50000 },
  widthMm: { label: "Ancho", unit: "mm", group: "Especificaciones", type: "number", max: 10000 },
  heightMm: { label: "Alto", unit: "mm", group: "Especificaciones", type: "number", max: 10000 },
  seats: { label: "Plazas", unit: "", group: "Especificaciones", type: "integer", max: 100 },
  airbags: { label: "Bolsas de aire", unit: "", group: "Seguridad", type: "integer", max: 100 },
  abs: { label: "ABS", unit: "", group: "Seguridad", type: "boolean", max: 1 },
  esc: { label: "Control de estabilidad", unit: "", group: "Seguridad", type: "boolean", max: 1 },
  aeb: {
    label: "Frenado autónomo de emergencia",
    unit: "",
    group: "Seguridad",
    type: "boolean",
    max: 1,
  },
  powertrain: {
    label: "Motorización",
    unit: "",
    group: "Especificaciones",
    type: "string",
    max: 500,
  },
  transmission: {
    label: "Transmisión",
    unit: "",
    group: "Especificaciones",
    type: "string",
    max: 500,
  },
  drivetrain: { label: "Tracción", unit: "", group: "Especificaciones", type: "string", max: 500 },
} as const;
export const specKeys = Object.keys(specDefinitions) as [
  keyof typeof specDefinitions,
  ...(keyof typeof specDefinitions)[],
];
const year = z.number().int().min(1886).max(2100);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v,
    "Fecha inválida.",
  );
const scope = { country: z.enum(countries).nullable(), modelYear: year.nullable() };
const specSchema = z
  .object({
    key: z.enum(specKeys),
    value: z
      .union([z.number().finite(), z.string().trim().min(1).max(500), z.boolean()])
      .nullable(),
    context: z.string().trim().max(500),
    evidence: evidenceSchema.nullable(),
    ...scope,
  })
  .strict()
  .superRefine((s, c) => {
    const def = specDefinitions[s.key];
    if (s.value !== null) {
      if (!s.evidence) c.addIssue({ code: "custom", message: "Cada dato requiere evidencia." });
      if (
        (def.type === "number" || def.type === "integer") &&
        (typeof s.value !== "number" ||
          s.value < 0 ||
          s.value > def.max ||
          (def.type === "integer" && !Number.isInteger(s.value)))
      )
        c.addIssue({ code: "custom", message: "Valor numérico fuera de rango o tipo incorrecto." });
      if (
        (def.type === "boolean" && typeof s.value !== "boolean") ||
        (def.type === "string" && typeof s.value !== "string")
      )
        c.addIssue({ code: "custom", message: "Tipo incorrecto para la especificación." });
      if (["Consumo"].includes(def.group) && !s.context)
        c.addIssue({
          code: "custom",
          message: "Consumo/autonomía requiere ciclo y condiciones; no asumir equivalencia.",
        });
    }
  });
export const vehicleDocumentSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    seo: seoMetadataSchema.optional(),
    nameEvidence: evidenceSchema,
    summary: z.string().trim().max(1500),
    summaryEvidence: evidenceSchema.nullable(),
    yearStart: year.nullable(),
    yearEnd: year.nullable(),
    yearEvidence: evidenceSchema.nullable(),
    modelYears: z.array(year).max(100),
    modelYearsEvidence: evidenceSchema.nullable(),
    specifications: z.array(specSchema).max(100),
    equipment: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(180),
            status: z.enum(["standard", "optional", "not_available", "unknown"]),
            notes: z.string().trim().max(500),
            evidence: evidenceSchema.nullable(),
            ...scope,
          })
          .strict(),
      )
      .max(100),
    prices: z
      .array(
        z
          .object({
            country: z.enum(countries),
            currency: z.enum(currencies),
            amountMinor: z.number().int().min(0).max(1e12).nullable(),
            modelYear: year.nullable(),
            validFrom: date,
            validUntil: date.nullable(),
            conditions: z.string().trim().min(1).max(1000),
            evidence: evidenceSchema.nullable(),
          })
          .strict(),
      )
      .max(100),
    gallery: z
      .array(
        z
          .object({
            mediaId: z.string().uuid(),
            caption: z.string().trim().max(300),
            evidence: evidenceSchema,
          })
          .strict(),
      )
      .max(12),
  })
  .strict()
  .superRefine((d, c) => {
    if (d.summary && !d.summaryEvidence)
      c.addIssue({ code: "custom", message: "El resumen requiere fuente." });
    if ((d.yearStart !== null || d.yearEnd !== null) && !d.yearEvidence)
      c.addIssue({ code: "custom", message: "Los años requieren fuente." });
    if (d.yearStart !== null && d.yearEnd !== null && d.yearStart > d.yearEnd)
      c.addIssue({ code: "custom", message: "Rango de años invertido." });
    if (d.modelYears.length && !d.modelYearsEvidence)
      c.addIssue({ code: "custom", message: "Los años modelo requieren fuente." });
    if (new Set(d.modelYears).size !== d.modelYears.length)
      c.addIssue({ code: "custom", message: "Años modelo repetidos." });
    const keys = d.specifications.map((s) => `${s.key}:${s.country}:${s.modelYear}`);
    if (new Set(keys).size !== keys.length)
      c.addIssue({ code: "custom", message: "Especificación repetida para el mismo país/año." });
    for (const e of d.equipment)
      if (e.status !== "unknown" && !e.evidence)
        c.addIssue({ code: "custom", message: "Equipamiento afirmado requiere fuente." });
    for (const p of d.prices) {
      if (p.amountMinor !== null && !p.evidence)
        c.addIssue({ code: "custom", message: "El precio requiere fuente." });
      if (p.validUntil && p.validUntil < p.validFrom)
        c.addIssue({ code: "custom", message: "Vigencia de precio invertida." });
    }
    for (let i = 0; i < d.prices.length; i++)
      for (let j = i + 1; j < d.prices.length; j++) {
        const a = d.prices[i]!,
          b = d.prices[j]!;
        if (
          a.amountMinor !== null &&
          b.amountMinor !== null &&
          a.country === b.country &&
          a.currency === b.currency &&
          a.modelYear === b.modelYear &&
          a.conditions.toLocaleLowerCase() === b.conditions.toLocaleLowerCase() &&
          a.validFrom <= (b.validUntil ?? "9999-12-31") &&
          b.validFrom <= (a.validUntil ?? "9999-12-31")
        )
          c.addIssue({
            code: "custom",
            message: "Precios con la misma condición y periodos superpuestos. Corrige su vigencia.",
          });
      }
    for (const scoped of [...d.specifications, ...d.equipment, ...d.prices])
      if (
        scoped.modelYear !== null &&
        d.modelYears.length &&
        !d.modelYears.includes(scoped.modelYear)
      )
        c.addIssue({
          code: "custom",
          message: "El dato corresponde a un año modelo no declarado.",
        });
  });
export type VehicleDocument = z.infer<typeof vehicleDocumentSchema>;
export function documentEvidence(d: VehicleDocument): Evidence[] {
  return [
    d.nameEvidence,
    d.summaryEvidence,
    d.yearEvidence,
    d.modelYearsEvidence,
    ...d.specifications.map((s) => s.evidence),
    ...d.equipment.map((e) => e.evidence),
    ...d.prices.map((p) => p.evidence),
    ...d.gallery.map((g) => g.evidence),
  ].filter((e): e is Evidence => e !== null);
}
export const vehicleUrl = (vehicle: string | { id: string; path?: string }) =>
  typeof vehicle === "string"
    ? `/vehiculos/${vehicle}`
    : (vehicle.path ?? `/vehiculos/${vehicle.id}`);
export function priceState(
  price: VehicleDocument["prices"][number],
  now = new Date(),
): "unavailable" | "historical" | "future" | "unconfirmed" | "current" {
  if (price.amountMinor === null) return "unavailable";
  const day = now.toISOString().slice(0, 10);
  if (price.validFrom > day) return "future";
  if (price.validUntil && price.validUntil < day) return "historical";
  if (
    !price.validUntil ||
    !price.evidence ||
    now.getTime() - Date.parse(price.evidence.observedAt) > 30 * 86400000
  )
    return "unconfirmed";
  return "current";
}
export function priceLabel(p: VehicleDocument["prices"][number]) {
  if (p.amountMinor === null) return "No disponible";
  const digits =
    new Intl.NumberFormat("es", { style: "currency", currency: p.currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: p.currency,
    currencyDisplay: "code",
  }).format(p.amountMinor / 10 ** digits);
}

export function vehiclePath(chain: { slug: string }[], id: string) {
  const label = chain
    .map((e) => e.slug)
    .join("-")
    .slice(0, 140)
    .replace(/-+$/, "");
  return `/vehiculos/${label}-${id}`;
}
export function vehicleIdFromPath(segment: string) {
  const id = segment.slice(-36);
  return /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
    segment,
  ) && segment.length <= 177
    ? id
    : null;
}
