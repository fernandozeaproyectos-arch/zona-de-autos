import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  pageGroup,
  eventSchema,
  campaignSchema,
  settingsSchema,
  leadSchema,
  affiliateSchema,
} from "@/features/business/model";
import { AffiliateDisclosure } from "@/components/content/affiliate-disclosure";
import { AnalyticsTracker } from "@/components/site/business-widgets";
const id = "11111111-1111-4111-8111-111111111111";
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
describe("monetization disclosure and minimised optional analytics", () => {
  it("classifies public pages without persisting queries, slugs, identifiers or private paths", () => {
    expect(pageGroup("/buscar?q=private-email@example.test")).toBe("search");
    expect(pageGroup("/calculadoras?price=999999&down=100#private")).toBe("calculators");
    expect(pageGroup("/articulos/ejemplo-publicado")).toBe("article");
    expect(pageGroup("/admin")).toBeNull();
    expect(pageGroup("/api/cms/articles")).toBeNull();
    expect(pageGroup("https://other.example.test")).toBeNull();
  });
  it("rejects extra identifying dimensions and arbitrary telemetry", () => {
    expect(
      eventSchema.safeParse({ id, event: "page_view", page: "search", query: "sensitive" }).success,
    ).toBe(false);
    expect(eventSchema.safeParse({ id, event: "email", page: "home" }).success).toBe(false);
    expect(eventSchema.safeParse({ id, event: "page_view", page: "admin" }).success).toBe(false);
  });
  it("makes no analytics request or consent storage for unconsented reading and actions", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(
      <>
        <AnalyticsTracker />
        <button data-insight="affiliate_click">Acción de prueba</button>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Acción de prueba" }));
    await Promise.resolve();
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });
  it("identifies affiliate links and protects outgoing referrer", () => {
    render(
      <AffiliateDisclosure
        affiliate={{
          authorized: true,
          disclosure: "Acuerdo original de prueba: podemos recibir comisión si compras.",
          links: [
            {
              label: "Visitar comercio",
              merchant: "Comercio de prueba",
              url: "https://merchant.example.test/product",
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Enlaces de afiliación" })).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("rel", "sponsored nofollow noopener noreferrer");
    expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
  });
  it("does not publish an unauthorised affiliate block", () => {
    const { container } = render(
      <AffiliateDisclosure
        affiliate={{ authorized: false, disclosure: "No aprobado", links: [] }}
      />,
    );
    expect(container.querySelector("a")).toBeNull();
  });
  it("rejects unsafe affiliate URLs and unapproved campaigns", () => {
    for (const url of [
      "javascript:alert(1)",
      "https://user:password@example.test",
      "https://merchant.example.test/?email=reader@example.test",
    ]) {
      expect(
        affiliateSchema.safeParse({
          authorized: true,
          disclosure: "Declaración original",
          links: [{ label: "Link", merchant: "Merchant", url }],
        }).success,
      ).toBe(false);
    }
    expect(
      campaignSchema.safeParse({
        slot: "home-banner",
        sponsor: "Fixture",
        title: "Fixture",
        body: "",
        url: "https://merchant.example.test",
        startsAt: "2026-01-01T00:00:00Z",
        endsAt: "2026-01-02T00:00:00Z",
        authorized: false,
      }).success,
    ).toBe(false);
  });
  it("cannot enable collecting commercial details without a responsible party and notice", () => {
    const config = {
      version: 1,
      analyticsPaused: false,
      dailyLimit: 5000,
      commercialEnabled: false,
      controllerName: "",
      privacyContact: "",
      commercialNotice: "",
      retentionDays: 30,
      reason: "Configuración de prueba aislada",
    };
    expect(settingsSchema.safeParse(config).success).toBe(true);
    expect(settingsSchema.safeParse({ ...config, commercialEnabled: true }).success).toBe(false);
  });
  it("requires explicit purpose-specific consent and a notice version for commercial data", () => {
    const lead = {
      requestId: id,
      erasureToken: "a".repeat(64),
      name: "Fixture",
      email: "reader@example.test",
      company: "",
      message: "Consulta comercial original de prueba",
      consent: false,
      noticeVersion: 1,
    };
    expect(leadSchema.safeParse(lead).success).toBe(false);
    expect(leadSchema.safeParse({ ...lead, consent: true }).success).toBe(true);
  });
});
