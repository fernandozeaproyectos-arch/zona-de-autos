import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import {
  vehicleDocumentSchema,
  sourceSchema,
  priceState,
  priceLabel,
  type VehicleDocument,
} from "../features/vehicles/model";
import { VehicleCatalog } from "../components/site/vehicle-page";
const evidence = {
  sourceRevisionId: "11111111-1111-4111-8111-111111111111",
  locator: "Documento autorizado de prueba",
  observedAt: "2026-01-10T00:00:00Z",
};
const doc: VehicleDocument = {
  name: "Ficha aislada",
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
};
const price = {
  country: "MX" as const,
  currency: "MXN" as const,
  amountMinor: 123456,
  modelYear: null,
  validFrom: "2026-01-01",
  validUntil: "2026-01-31",
  conditions: "Fixture",
  evidence,
};
afterEach(cleanup);
describe("validated vehicle facts and price interpretation", () => {
  it("keeps unknown separate from zero and false; rejects untyped/missing evidence", () => {
    const spec = {
      key: "consumptionL100Km",
      value: 0,
      context: "Ciclo de prueba",
      country: "MX",
      modelYear: null,
      evidence,
    };
    expect(vehicleDocumentSchema.safeParse({ ...doc, specifications: [spec] }).success).toBe(true);
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        specifications: [{ ...spec, value: null, evidence: null }],
      }).success,
    ).toBe(true);
    expect(
      vehicleDocumentSchema.safeParse({ ...doc, specifications: [{ ...spec, value: "0" }] })
        .success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({ ...doc, specifications: [{ ...spec, evidence: null }] })
        .success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({ ...doc, specifications: [{ ...spec, context: "" }] })
        .success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        specifications: [{ ...spec, key: "abs", value: false }],
      }).success,
    ).toBe(true);
  });
  it("validates dates, years, scopes and source authorization", () => {
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        yearStart: 2027,
        yearEnd: 2026,
        yearEvidence: evidence,
      }).success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({ ...doc, prices: [{ ...price, validFrom: "2026-02-30" }] })
        .success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        modelYears: [2026],
        modelYearsEvidence: evidence,
        prices: [{ ...price, modelYear: 2025 }],
      }).success,
    ).toBe(false);
    expect(
      sourceSchema.safeParse({
        title: "Fuente",
        url: "https://u:p@example.test",
        license: "Fixture",
        authorizationNote: "Fixture",
        authorized: true,
        checkedAt: null,
        expiresAt: null,
      }).success,
    ).toBe(false);
  });
  it("does not declare current prices without explicit period and recent evidence", () => {
    expect(priceState(price, new Date("2026-01-15T12:00:00Z"))).toBe("current");
    expect(priceState(price, new Date("2026-02-01T00:00:00Z"))).toBe("historical");
    expect(priceState(price, new Date("2025-12-31T12:00:00Z"))).toBe("future");
    expect(priceState({ ...price, validUntil: null }, new Date("2026-01-15T00:00:00Z"))).toBe(
      "unconfirmed",
    );
    expect(
      priceState({ ...price, validUntil: "2026-12-31" }, new Date("2026-03-01T00:00:00Z")),
    ).toBe("unconfirmed");
    expect(priceState({ ...price, amountMinor: null }, new Date())).toBe("unavailable");
  });
  it("rejects overlapping prices for the same market, year and commercial conditions", () => {
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        prices: [price, { ...price, amountMinor: 200000 }],
      }).success,
    ).toBe(false);
    expect(
      vehicleDocumentSchema.safeParse({
        ...doc,
        prices: [
          price,
          { ...price, conditions: "Otra condición documentada", amountMinor: 200000 },
        ],
      }).success,
    ).toBe(true);
  });
  it("formats integer minor units per currency without turning null into zero", () => {
    expect(priceLabel(price)).toContain("1,234.56");
    expect(priceLabel({ ...price, currency: "CLP", amountMinor: 1000 })).toContain("1,000");
    expect(priceLabel({ ...price, amountMinor: null })).toBe("No disponible");
    expect(priceLabel({ ...price, amountMinor: 0 })).toContain("0.00");
  });
  it("uses an honest empty catalog instead of demo vehicles", () => {
    render(<VehicleCatalog data={{ status: "ready", vehicles: [], hasIndexableContent: false }} />);
    expect(screen.getByText("Todavía no hay fichas verificadas publicadas.")).toBeInTheDocument();
    expect(screen.getByText(/No se muestran precios ni disponibilidad/)).toBeInTheDocument();
  });
});
