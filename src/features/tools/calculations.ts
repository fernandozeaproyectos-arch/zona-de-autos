import { z } from "zod";
import { currencies } from "../vehicles/model.ts";
import { financeFields, ownershipFields, rawValues, fieldLabels, type RawValues } from "./model.ts";
const money = z.number().int().min(0).max(1e12),
  currency = z.enum(currencies);
export function currencyDigits(code: string) {
  return (
    new Intl.NumberFormat("es-MX", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}
export function moneyText(minor: number, code: string) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: code,
    currencyDisplay: "code",
  }).format(minor / 10 ** currencyDigits(code));
}
export function parseDecimal(value: string, label: string) {
  if (!/^\d+(?:[.,]\d{1,6})?$/.test(value.trim()))
    throw new Error(`${label}: escribe un número sin separadores de miles.`);
  const n = Number(value.replace(",", "."));
  if (!Number.isFinite(n)) throw new Error(`${label}: número fuera de rango.`);
  return n;
}
export function parseMoney(value: string, code: string, label: string) {
  const digits = currencyDigits(code);
  const pattern = new RegExp(`^\\d+${digits ? `(?:[.,]\\d{1,${digits}})?` : ""}$`);
  if (!pattern.test(value.trim()))
    throw new Error(`${label}: usa hasta ${digits} decimales, sin separadores de miles.`);
  const parts = value.trim().split(/[.,]/),
    whole = BigInt(parts[0]!),
    fraction = BigInt((parts[1] ?? "").padEnd(digits, "0") || "0"),
    minor = whole * 10n ** BigInt(digits) + fraction;
  if (minor > 1000000000000n) throw new Error(`${label}: importe fuera de rango.`);
  return Number(minor);
}
const scale = 1_000_000n;
const decimal6 = z
  .number()
  .finite()
  .refine(
    (v) => Math.abs(v * Number(scale) - Math.round(v * Number(scale))) < 0.000001,
    "Usa hasta seis decimales.",
  );
const scaled = (v: number) => BigInt(Math.round(v * Number(scale)));
// Integer arithmetic: round half away from zero, including negative ownership costs.
function rounded(n: bigint, d: bigint) {
  const sign = n < 0n ? -1n : 1n;
  const result = Number(sign * ((2n * (n * sign) + d) / (2n * d)));
  if (!Number.isSafeInteger(result))
    throw new Error(
      "Los supuestos superan el límite de cálculo seguro; reduce importes o consumo.",
    );
  return result;
}
export const financeSchema = z
  .object({
    currency,
    priceMinor: money.positive(),
    downMinor: money,
    annualRatePct: z.number().finite().min(0).max(100).pipe(decimal6),
    months: z.number().int().min(1).max(120),
    financedFeeMinor: money,
    upfrontFeeMinor: money,
  })
  .strict()
  .superRefine((v, c) => {
    if (v.downMinor > v.priceMinor)
      c.addIssue({ code: "custom", message: "El enganche no puede superar el precio." });
  });
export type FinanceInput = z.infer<typeof financeSchema>;
export function finance(input: FinanceInput) {
  const v = financeSchema.parse(input),
    principal = v.priceMinor - v.downMinor + v.financedFeeMinor,
    r = v.annualRatePct / 1200;
  const a = scaled(v.annualRatePct),
    b = 1200n * scale;
  const growth = (b + a) ** BigInt(v.months),
    base = b ** BigInt(v.months);
  const regularPaymentMinor =
    a === 0n
      ? rounded(BigInt(principal), BigInt(v.months))
      : rounded(BigInt(principal) * a * growth, b * (growth - base));
  let balance = principal;
  const schedule: {
    month: number;
    paymentMinor: number;
    interestMinor: number;
    principalMinor: number;
    balanceMinor: number;
  }[] = [];
  for (let month = 1; month <= v.months && balance > 0; month++) {
    const interest = rounded(BigInt(balance) * a, b),
      payment =
        month === v.months ? balance + interest : Math.min(regularPaymentMinor, balance + interest),
      capital = payment - interest;
    balance -= capital;
    schedule.push({
      month,
      paymentMinor: payment,
      interestMinor: interest,
      principalMinor: capital,
      balanceMinor: balance,
    });
  }
  const payments = schedule.reduce((s, r) => s + r.paymentMinor, 0),
    interest = schedule.reduce((s, r) => s + r.interestMinor, 0);
  return {
    principalMinor: principal,
    regularPaymentMinor,
    lastPaymentMinor: schedule.at(-1)?.paymentMinor ?? 0,
    totalPaymentsMinor: payments,
    totalInterestMinor: interest,
    creditCostMinor: interest + v.financedFeeMinor + v.upfrontFeeMinor,
    totalPurchaseOutflowMinor: v.downMinor + v.upfrontFeeMinor + payments,
    effectiveInterestAnnualPct: Math.expm1(12 * Math.log1p(r)) * 100,
    schedule,
  };
}
export const ownershipSchema = z
  .object({
    currency,
    mode: z.enum(["fuel", "electric", "mixed"]),
    purchaseMinor: money,
    resaleMinor: money,
    years: z.number().int().min(1).max(20),
    annualKm: z.number().int().min(0).max(250000),
    fuelConsumption: z.number().finite().min(0).max(1000).pipe(decimal6),
    fuelPriceMinor: money,
    electricConsumption: z.number().finite().min(0).max(1000).pipe(decimal6),
    electricPriceMinor: money,
    insuranceMinor: money,
    maintenanceMinor: money,
    taxesMinor: money,
    parkingMinor: money,
    oneTimeMinor: money,
    financingCostMinor: money,
  })
  .strict();
export type OwnershipInput = z.infer<typeof ownershipSchema>;
export function ownership(input: OwnershipInput) {
  const v = ownershipSchema.parse(input);
  const fuel =
      v.mode === "electric"
        ? 0
        : rounded(
            BigInt(v.annualKm) * scaled(v.fuelConsumption) * BigInt(v.fuelPriceMinor),
            100n * scale,
          ),
    electric =
      v.mode === "fuel"
        ? 0
        : rounded(
            BigInt(v.annualKm) * scaled(v.electricConsumption) * BigInt(v.electricPriceMinor),
            100n * scale,
          ),
    annualRunning =
      fuel + electric + v.insuranceMinor + v.maintenanceMinor + v.taxesMinor + v.parkingMinor,
    totalRunning = annualRunning * v.years,
    depreciation = v.purchaseMinor - v.resaleMinor,
    net = depreciation + totalRunning + v.oneTimeMinor + v.financingCostMinor,
    totalKm = v.annualKm * v.years;
  if (
    ![
      annualRunning,
      totalRunning,
      net,
      v.purchaseMinor + totalRunning + v.oneTimeMinor + v.financingCostMinor,
    ].every(Number.isSafeInteger)
  )
    throw new Error(
      "Los supuestos superan el límite de cálculo seguro; reduce importes o duración.",
    );
  return {
    annualFuelMinor: fuel,
    annualElectricMinor: electric,
    annualRunningMinor: annualRunning,
    totalRunningMinor: totalRunning,
    valueChangeMinor: depreciation,
    cashOutflowMinor: v.purchaseMinor + totalRunning + v.oneTimeMinor + v.financingCostMinor,
    netCostMinor: net,
    monthlyNetMinor: rounded(BigInt(net), BigInt(v.years * 12)),
    totalKm,
    costPerKmMinor: totalKm === 0 ? null : net / totalKm,
    annuals: Array.from({ length: v.years }, (_, i) => ({
      year: i + 1,
      runningMinor: annualRunning,
      cumulativeRunningMinor: annualRunning * (i + 1),
    })),
  };
}
function required(v: RawValues, key: string) {
  const s = v[key];
  if (s === undefined || s === "")
    throw new Error(
      `Completa ${fieldLabels[key] ?? "el supuesto"}; escribe cero si no lo incluyes.`,
    );
  return s;
}
export function calculatorResult(raw: unknown) {
  const p = rawValues(raw, ["tool", ...new Set([...financeFields, ...ownershipFields])]),
    v = p.values,
    tool = v["tool"] ?? "financing";
  const base = { tool, values: v, errors: [...p.errors] };
  if (!["financing", "ownership"].includes(tool))
    return {
      ...base,
      errors: [...base.errors, "Elige una calculadora válida."],
      result: null,
      input: null,
    };
  const active = tool === "financing" ? financeFields : ownershipFields;
  if (!currency.safeParse(v["currency"] ?? "MXN").success)
    return {
      ...base,
      errors: [...base.errors, "Selecciona una moneda admitida."],
      result: null,
      input: null,
    };
  if (tool === "ownership" && !["fuel", "electric", "mixed"].includes(v["mode"] ?? "fuel"))
    return {
      ...base,
      errors: [...base.errors, "Selecciona un tipo de consumo válido."],
      result: null,
      input: null,
    };
  if (!active.some((k) => k !== "currency" && k !== "mode" && v[k] !== undefined))
    return { ...base, result: null, input: null };
  if (base.errors.length) return { ...base, result: null, input: null };
  try {
    const code = currency.parse(v["currency"] ?? "MXN"),
      m = (key: string) => parseMoney(required(v, key), code, fieldLabels[key] ?? key),
      n = (key: string) => parseDecimal(required(v, key), fieldLabels[key] ?? key);
    if (tool === "financing") {
      const input = financeSchema.parse({
        currency: code,
        priceMinor: m("price"),
        downMinor: m("down"),
        annualRatePct: n("annualRate"),
        months: n("months"),
        financedFeeMinor: m("financedFee"),
        upfrontFeeMinor: m("upfrontFee"),
      });
      return { ...base, input, result: { kind: "financing" as const, ...finance(input) } };
    }
    const mode = z.enum(["fuel", "electric", "mixed"]).parse(v["mode"] ?? "fuel");
    const input = ownershipSchema.parse({
      currency: code,
      mode,
      purchaseMinor: m("purchase"),
      resaleMinor: m("resale"),
      years: n("years"),
      annualKm: n("annualKm"),
      fuelConsumption: mode === "electric" ? 0 : n("fuelConsumption"),
      fuelPriceMinor: mode === "electric" ? 0 : m("fuelPrice"),
      electricConsumption: mode === "fuel" ? 0 : n("electricConsumption"),
      electricPriceMinor: mode === "fuel" ? 0 : m("electricPrice"),
      insuranceMinor: m("insurance"),
      maintenanceMinor: m("maintenance"),
      taxesMinor: m("taxes"),
      parkingMinor: m("parking"),
      oneTimeMinor: m("oneTime"),
      financingCostMinor: m("financingCost"),
    });
    return { ...base, input, result: { kind: "ownership" as const, ...ownership(input) } };
  } catch (e) {
    return {
      ...base,
      result: null,
      input: null,
      errors: [
        ...base.errors,
        ...(e instanceof z.ZodError
          ? e.issues.map((i) => {
              const key = String(i.path[0] ?? "")
                  .replace(/Minor$/, "")
                  .replace("annualRatePct", "annualRate"),
                label = fieldLabels[key] ?? "Supuesto";
              return i.code === "too_small"
                ? `${label}: debe ser ${i.inclusive ? "al menos" : "mayor que"} ${i.minimum}.`
                : i.code === "too_big"
                  ? `${label}: supera el máximo admitido (${i.maximum}).`
                  : i.code === "invalid_type"
                    ? `${label}: introduce un número válido${i.expected === "integer" ? " entero" : ""}.`
                    : i.message;
            })
          : [e instanceof Error ? e.message : "Revisa los valores ingresados."]),
      ],
    };
  }
}
