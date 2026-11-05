import { z } from "zod";
import { normalizeFeedUrl } from "../rss/model.ts";
import { canonicalUrl } from "../rss/parser.ts";
import { normalizeSourceDate } from "../rss/dates.ts";
const citationUrl = z
  .string()
  .trim()
  .max(2048)
  .transform((v, ctx) => {
    try {
      return canonicalUrl(v, v);
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "URL pública válida requerida." });
      return z.NEVER;
    }
  });
const url = z
  .string()
  .trim()
  .max(2048)
  .transform((v, ctx) => {
    try {
      return normalizeFeedUrl(v);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "URL HTTPS pública sin credenciales requerida.",
      });
      return z.NEVER;
    }
  });
export const sourceSchema = z
  .object({
    medium: z.string().trim().min(1).max(160),
    url: citationUrl,
    documentType: z.enum(["reporting", "press_release", "specification", "other"]),
    rssField: z.enum(["title", "summary"]),
    publishedAt: z.string().datetime({ offset: true }).nullable(),
    excerpt: z.string().max(600),
    authorized: z.boolean(),
    permissionsNote: z.string().trim().max(1000),
    termsUrl: z.union([url, z.literal("")]),
    permissionExpiresAt: z.string().datetime({ offset: true }).nullable(),
    checkedAt: z.string().datetime({ offset: true }).nullable(),
    organizationGroup: z.string().trim().max(120),
    independenceConfirmed: z.boolean(),
    independenceNote: z.string().trim().max(500),
    officialConfirmed: z.boolean(),
    officialNote: z.string().trim().max(500),
    allowQuotes: z.boolean(),
    quoteLimit: z.number().int().min(0).max(250),
  })
  .strict()
  .superRefine((s, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (
      s.authorized &&
      (!s.permissionsNote || !s.termsUrl || !s.permissionExpiresAt || !s.checkedAt)
    )
      bad("Autorizar requiere términos, evidencia, fecha de comprobación y caducidad.");
    if (s.independenceConfirmed && (!s.organizationGroup || !s.independenceNote))
      bad("Documenta organización e independencia.");
    if (
      s.officialConfirmed &&
      (!s.officialNote || !["press_release", "specification"].includes(s.documentType))
    )
      bad("Prioridad oficial requiere documento primario y comprobación humana.");
    if (s.allowQuotes && (!s.authorized || s.quoteLimit < 1))
      bad("Las citas requieren permiso específico y límite.");
  });
export type SourceInput = z.infer<typeof sourceSchema>;
export const claimSchema = z
  .object({
    kind: z.enum(["fact", "date", "figure", "quote", "context", "specification"]),
    subject: z.string().trim().min(1).max(120),
    predicate: z.string().trim().min(1).max(120),
    scope: z.string().trim().min(1).max(160),
    value: z.string().trim().max(300),
    unit: z.string().trim().max(40),
    statement: z.string().trim().max(600),
    important: z.boolean(),
    citations: z
      .array(
        z
          .object({
            sourceId: z.string().uuid(),
            stance: z.enum(["supports", "contradicts", "context"]),
          })
          .strict(),
      )
      .min(1)
      .max(12),
    quote: z
      .object({
        sourceId: z.string().uuid(),
        start: z.number().int().min(0).max(600),
        end: z.number().int().min(1).max(600),
      })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (c.kind === "quote") {
      if (
        !c.quote ||
        c.quote.end <= c.quote.start ||
        c.value ||
        c.statement ||
        !c.citations.some((x) => x.sourceId === c.quote?.sourceId && x.stance === "supports")
      )
        bad(
          "Cita exacta requiere rango de una evidencia de apoyo; no pegues otra copia del texto.",
        );
    } else if (!c.value || !c.statement || c.quote)
      bad("Completa valor y afirmación; los rangos son solo para citas.");
    if (c.kind === "figure" && (!/^-?\d{1,12}(?:[.,]\d{1,6})?$/.test(c.value) || !c.unit))
      bad("Cifra requiere valor numérico literal y unidad.");
    if (c.kind === "specification" && /^-?\d{1,12}(?:[.,]\d{1,6})?$/.test(c.value) && !c.unit)
      bad("Especificación numérica requiere unidad.");
    if (
      c.kind === "date" &&
      (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(c.value) ||
        normalizeSourceDate(c.value.length === 10 ? `${c.value}T00:00:00Z` : c.value).status !==
          "valid")
    )
      bad("Usa fecha ISO válida y zona explícita si incluyes hora.");
    if (new Set(c.citations.map((x) => x.sourceId)).size !== c.citations.length)
      bad("No repitas una fuente en la misma afirmación.");
  });
export type ClaimInput = z.infer<typeof claimSchema>;
export interface SourceView {
  id: string;
  kind: "rss" | "document";
  data: SourceInput;
  available: boolean;
  reasons: string[];
  text: string;
  url: string;
  originKey: string;
  publishedAt: string | null;
  observedAt: string;
  signature: string;
}
export interface ClaimView {
  id: string;
  data: ClaimInput;
  review: "pending" | "verified" | "rejected";
  reviewReason: string | null;
  verificationCurrent: boolean;
  confidence: "insufficient" | "single_source" | "corroborated" | "primary_reviewed";
  quoteText: string | null;
  issues: string[];
}
export interface Gap {
  description: string;
  blocking: boolean;
  resolved: boolean;
  resolution: string;
}
export const gapsSchema = z
  .array(
    z
      .object({
        description: z.string().trim().min(1).max(500),
        blocking: z.boolean(),
        resolved: z.boolean(),
        resolution: z.string().trim().max(500),
      })
      .strict()
      .superRefine((g, ctx) => {
        if (g.resolved && g.resolution.length < 5)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Resolver laguna requiere motivo.",
          });
      }),
  )
  .max(30);
export interface Conflict {
  key: string;
  claimIds: string[];
  description: string;
}
export interface FactCard {
  eventId: string;
  version: number;
  title: string;
  sources: SourceView[];
  claims: ClaimView[];
  gaps: Gap[];
  risks: string[];
  conflicts: Conflict[];
  sensitiveReviewCurrent: boolean;
  sensitiveReviewReason: string | null;
  gate: { allowed: boolean; reasons: string[]; eligibleClaimIds: string[] };
}
