import { describe, it, expect } from "vitest";
import {
  finance,
  ownership,
  calculatorResult,
  parseMoney,
  type FinanceInput,
  type OwnershipInput,
} from "../features/tools/calculations";
import { comparisonPath, comparisonInput, searchPath, toolPath } from "../features/tools/model";
const loan: FinanceInput = {
  currency: "MXN",
  priceMinor: 10000,
  downMinor: 0,
  annualRatePct: 12,
  months: 2,
  financedFeeMinor: 0,
  upfrontFeeMinor: 0,
};
const costs: OwnershipInput = {
  currency: "MXN",
  mode: "fuel",
  purchaseMinor: 20000000,
  resaleMinor: 10000000,
  years: 5,
  annualKm: 10000,
  fuelConsumption: 8,
  fuelPriceMinor: 2000,
  electricConsumption: 15,
  electricPriceMinor: 400,
  insuranceMinor: 1000000,
  maintenanceMinor: 500000,
  taxesMinor: 200000,
  parkingMinor: 100000,
  oneTimeMinor: 100000,
  financingCostMinor: 2000000,
};
describe("checked financing calculations in minor currency units", () => {
  it("matches a hand-calculated two-month loan", () => {
    const r = finance(loan);
    expect(r.regularPaymentMinor).toBe(5075);
    expect(r.schedule).toEqual([
      {
        month: 1,
        paymentMinor: 5075,
        interestMinor: 100,
        principalMinor: 4975,
        balanceMinor: 5025,
      },
      { month: 2, paymentMinor: 5075, interestMinor: 50, principalMinor: 5025, balanceMinor: 0 },
    ]);
    expect(r.totalInterestMinor).toBe(150);
    expect(r.totalPaymentsMinor).toBe(10150);
  });
  it("handles zero interest and adjusts the last cent instead of leaving residual debt", () => {
    const r = finance({ ...loan, annualRatePct: 0, months: 3 });
    expect(r.schedule.map((r) => r.paymentMinor)).toEqual([3333, 3333, 3334]);
    expect(r.totalPaymentsMinor).toBe(10000);
    expect(r.totalInterestMinor).toBe(0);
  });
  it("separates principal, financed fees, upfront fees and down payment", () => {
    const r = finance({
      ...loan,
      priceMinor: 100000,
      downMinor: 20000,
      annualRatePct: 0,
      months: 36,
      financedFeeMinor: 1000,
      upfrontFeeMinor: 500,
    });
    expect(r.principalMinor).toBe(81000);
    expect(r.regularPaymentMinor).toBe(2250);
    expect(r.creditCostMinor).toBe(1500);
    expect(r.totalPurchaseOutflowMinor).toBe(101500);
  });
  it("has no phantom loan when the full price is paid upfront", () => {
    const r = finance({ ...loan, downMinor: 10000 });
    expect(r.schedule).toEqual([]);
    expect(r.regularPaymentMinor).toBe(0);
    expect(r.totalPurchaseOutflowMinor).toBe(10000);
  });
  it.each([0, 0.000001, 12, 100])(
    "preserves amortization invariants at nominal annual rate %s",
    (rate) => {
      for (const principal of [1, 10000, 1e9])
        for (const months of [1, 12, 120]) {
          const r = finance({ ...loan, priceMinor: principal, annualRatePct: rate, months });
          expect(r.schedule.at(-1)!.balanceMinor).toBe(0);
          expect(r.schedule.reduce((s, r) => s + r.principalMinor, 0)).toBe(principal);
          expect(r.totalPaymentsMinor).toBe(principal + r.totalInterestMinor);
          expect(
            r.schedule.every(
              (r) =>
                Number.isSafeInteger(r.paymentMinor) &&
                r.principalMinor >= 0 &&
                r.balanceMinor >= 0,
            ),
          ).toBe(true);
        }
    },
  );
  it("rejects impossible principal/rate/term values", () => {
    expect(() => finance({ ...loan, downMinor: 10001 })).toThrow();
    expect(() => finance({ ...loan, annualRatePct: -1 })).toThrow();
    expect(() => finance({ ...loan, months: 0 })).toThrow();
    expect(() => finance({ ...loan, months: 1.5 })).toThrow();
    expect(() => finance({ ...loan, priceMinor: Infinity })).toThrow();
  });
});
describe("ownership with explicit energy and cash-flow assumptions", () => {
  it("matches a manual five-year total without double counting purchase principal", () => {
    const r = ownership(costs);
    expect(r.annualFuelMinor).toBe(1600000);
    expect(r.annualRunningMinor).toBe(3400000);
    expect(r.totalRunningMinor).toBe(17000000);
    expect(r.valueChangeMinor).toBe(10000000);
    expect(r.netCostMinor).toBe(29100000);
    expect(r.cashOutflowMinor).toBe(39100000);
    expect(r.monthlyNetMinor).toBe(485000);
    expect(r.costPerKmMinor).toBe(582);
  });
  it("handles electric and mixed use without charging inactive fuel", () => {
    expect(ownership({ ...costs, mode: "electric" }).annualFuelMinor).toBe(0);
    expect(ownership({ ...costs, mode: "electric" }).annualElectricMinor).toBe(600000);
    const mixed = ownership({ ...costs, mode: "mixed" });
    expect(mixed.annualFuelMinor + mixed.annualElectricMinor).toBe(2200000);
    expect(ownership(costs).annualElectricMinor).toBe(0);
  });
  it("does not turn undefined cost per kilometre into zero", () => {
    const r = ownership({ ...costs, annualKm: 0 });
    expect(r.costPerKmMinor).toBe(null);
    expect(r.annualFuelMinor).toBe(0);
  });
  it("keeps resale appreciation as an explicit hypothesis, not a guaranteed profit", () => {
    const r = ownership({
      ...costs,
      purchaseMinor: 100,
      resaleMinor: 200,
      annualKm: 0,
      insuranceMinor: 0,
      maintenanceMinor: 0,
      taxesMinor: 0,
      parkingMinor: 0,
      oneTimeMinor: 0,
      financingCostMinor: 0,
    });
    expect(r.netCostMinor).toBe(-100);
  });
});
describe("shareable validated calculator inputs", () => {
  it("parses decimals exactly into minor units and rejects thousands ambiguity", () => {
    expect(parseMoney("1234,56", "MXN", "Precio")).toBe(123456);
    expect(parseMoney("1234.56", "MXN", "Precio")).toBe(123456);
    expect(parseMoney("1234", "CLP", "Precio")).toBe(1234);
    expect(() => parseMoney("1,234.56", "MXN", "Precio")).toThrow();
    expect(() => parseMoney("1234.5", "CLP", "Precio")).toThrow();
    expect(() => parseMoney("-1", "MXN", "Precio")).toThrow();
    expect(() => parseMoney("1e3", "MXN", "Precio")).toThrow();
  });
  it("starts empty, reports missing assumptions and rejects invalid shared values", () => {
    expect(calculatorResult({}).result).toBe(null);
    expect(calculatorResult({}).errors).toEqual([]);
    expect(calculatorResult({ tool: "ownership", currency: "XXX" }).errors.length).toBeGreaterThan(
      0,
    );
    expect(calculatorResult({ price: "100" }).errors[0]).toContain("Enganche");
    expect(calculatorResult({ price: ["10", "20"] }).errors.length).toBeGreaterThan(0);
  });
  it("reproduces the same result from the shared URL", () => {
    const values = {
      tool: "financing",
      currency: "MXN",
      price: "100",
      down: "0",
      annualRate: "12",
      months: "2",
      financedFee: "0",
      upfrontFee: "0",
    };
    const path = toolPath("/calculadoras", values);
    expect(
      calculatorResult(Object.fromEntries(new URL(path, "https://example.test").searchParams))
        .result,
    ).toEqual(calculatorResult(values).result);
    expect(searchPath("eléctrico familiar")).toContain("q=");
  });
  it("limits comparison selections and preserves stable IDs and scope", () => {
    const a = "11111111-1111-4111-8111-111111111111",
      b = "22222222-2222-4222-8222-222222222222";
    const path = comparisonPath([a, b], { country: "MX", year: 2026, currency: "MXN" });
    expect(
      comparisonInput(Object.fromEntries(new URL(path, "https://example.test").searchParams)).input
        ?.ids,
    ).toEqual([a, b]);
    expect(comparisonInput({ ids: [a, b] }).errors.length).toBeGreaterThan(0);
    expect(comparisonInput({ ids: `${a},${a}` }).input).toBe(null);
  });
});

describe("exact monetary rounding and safe arithmetic", () => {
  it("rounds half a minor unit consistently and accepts six decimal rates", () => {
    expect(
      finance({ ...loan, priceMinor: 50, annualRatePct: 12, months: 1 }).totalInterestMinor,
    ).toBe(1);
    expect(
      ownership({ ...costs, annualKm: 1, fuelConsumption: 50, fuelPriceMinor: 1 }).annualFuelMinor,
    ).toBe(1);
    expect(() => finance({ ...loan, annualRatePct: 1.1234567 })).toThrow();
  });
  it("rejects scenarios whose energy cost would exceed exact integer arithmetic", () => {
    expect(() =>
      ownership({ ...costs, annualKm: 250000, fuelConsumption: 1000, fuelPriceMinor: 1e12 }),
    ).toThrow(/seguro/);
  });
});
