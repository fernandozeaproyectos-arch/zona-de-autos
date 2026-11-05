import { z } from "zod";
export const consentVersion = 1;
export const pages = [
  "home",
  "articles",
  "article",
  "vehicles",
  "vehicle",
  "section",
  "search",
  "comparison",
  "calculators",
  "advisor",
  "community",
  "commercial",
  "privacy",
] as const;
export const events = [
  "page_view",
  "tool_submit",
  "advisor_query",
  "poll_vote",
  "favorite_change",
  "commercial_submit",
  "affiliate_click",
  "ad_click",
  "video_consent",
] as const;
export type InsightEvent = (typeof events)[number];
export const eventLabels: Record<InsightEvent, string> = {
  page_view: "Vistas consentidas",
  tool_submit: "Envíos de calculadora o buscador",
  advisor_query: "Intentos de consulta al asesor",
  poll_vote: "Intentos de voto",
  favorite_change: "Cambios de favoritos",
  commercial_submit: "Envíos de formulario comercial",
  affiliate_click: "Clics en afiliación",
  ad_click: "Clics publicitarios",
  video_consent: "Permisos de carga de video",
};
export function pageGroup(path: string): (typeof pages)[number] | null {
  // Query, fragments, titles, searches and external destinations never become dimensions.
  const p = path.split(/[?#]/)[0];
  const exact: Record<string, (typeof pages)[number]> = {
    "/": "home",
    "/articulos": "articles",
    "/vehiculos": "vehicles",
    "/buscar": "search",
    "/comparador": "comparison",
    "/calculadoras": "calculators",
    "/zona-ia": "advisor",
    "/comunidad": "community",
    "/comercial": "commercial",
    "/privacidad": "privacy",
  };
  if (p && exact[p]) return exact[p]!;
  if (/^\/articulos\/[a-z0-9-]+$/.test(p ?? "")) return "article";
  if (/^\/vehiculos\/[a-z0-9-]+$/.test(p ?? "")) return "vehicle";
  if (/^\/secciones\/[a-z0-9-]+$/.test(p ?? "")) return "section";
  return null;
}
export const safeCommercialUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      !/(token|secret|password|email|phone|correo)=/i.test(u.search)
    );
  }, "Usa HTTPS sin credenciales, datos personales ni secretos.");
export const affiliateSchema = z
  .object({
    authorized: z.boolean(),
    disclosure: z.string().trim().max(600),
    links: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(100),
            merchant: z.string().trim().min(1).max(100),
            url: safeCommercialUrl,
          })
          .strict(),
      )
      .max(6),
  })
  .strict();
export const campaignSchema = z
  .object({
    slot: z.enum(["home-banner", "article-footer"]),
    sponsor: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(100),
    body: z.string().trim().max(160),
    url: safeCommercialUrl,
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    authorized: z.literal(true),
  })
  .strict()
  .refine(
    (v) => Date.parse(v.endsAt) > Date.parse(v.startsAt),
    "El cierre debe ser posterior al inicio.",
  );
export const eventSchema = z
  .object({ id: z.string().uuid(), event: z.enum(events), page: z.enum(pages) })
  .strict();
export const leadSchema = z
  .object({
    requestId: z.string().uuid(),
    erasureToken: z.string().regex(/^[a-f0-9]{64}$/),
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(254),
    company: z.string().trim().max(120),
    message: z.string().trim().min(10).max(1500),
    consent: z.literal(true),
    noticeVersion: z.number().int().positive(),
  })
  .strict();
export const settingsSchema = z
  .object({
    version: z.number().int().positive(),
    analyticsPaused: z.boolean(),
    dailyLimit: z.number().int().min(10).max(50000),
    commercialEnabled: z.boolean(),
    controllerName: z.string().trim().max(200),
    privacyContact: z.string().trim().max(254),
    commercialNotice: z.string().trim().max(3000),
    retentionDays: z.number().int().min(1).max(90),
    reason: z.string().trim().min(10).max(500),
  })
  .strict()
  .superRefine((v, c) => {
    if (
      v.commercialEnabled &&
      (v.controllerName.length < 3 ||
        !z.string().email().safeParse(v.privacyContact).success ||
        v.commercialNotice.length < 40)
    )
      c.addIssue({
        code: "custom",
        message:
          "Antes de recibir consultas configura responsable, correo de privacidad y aviso comercial completo.",
      });
  });
// Intentionally no implementation or activation flag: external integrations need authorization.
export interface AdvertisingProvider {
  readonly authorized: true;
  renderPlacement(
    slot: string,
  ): Promise<{ label: string; destination: string; creativeAssetId?: string }>;
}
export interface AnalyticsProvider {
  readonly authorized: true;
  sendAggregate(input: { day: string; page: string; count: number }): Promise<void>;
}
