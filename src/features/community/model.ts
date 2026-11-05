import { z } from "zod";
export const questionSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(2, "Escribe al menos dos caracteres.")
      .max(160, "La pregunta admite hasta 160 caracteres."),
  })
  .strict();
export const pollSchema = z
  .object({
    question: z.string().trim().min(5).max(240),
    choices: z.array(z.string().trim().min(1).max(120)).min(2).max(6),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
  })
  .strict()
  .superRefine((v, c) => {
    if (new Set(v.choices.map((s) => s.toLocaleLowerCase("es"))).size !== v.choices.length)
      c.addIssue({ code: "custom", message: "Las opciones deben ser distintas." });
    if (Date.parse(v.endsAt) <= Date.parse(v.startsAt))
      c.addIssue({ code: "custom", message: "El cierre debe ser posterior al inicio." });
    if (Date.parse(v.endsAt) - Date.parse(v.startsAt) > 90 * 86400000)
      c.addIssue({ code: "custom", message: "Duración máxima: 90 días." });
  });
export const favoriteSchema = z
  .object({ kind: z.enum(["article", "vehicle"]), id: z.string().uuid() })
  .strict();
export const favoritesSchema = z.array(favoriteSchema).max(30);
export type Favorite = z.infer<typeof favoriteSchema>;
const stop = new Set(
  "que qué cual cuál cuales cuáles como cómo cuanto cuánto cuánto cuesta precio precios recomienda recomiendas recomendar mejor mejores comprar necesito quiero para una uno unos unas del las los con por sobre donde dónde tengo tiene hay auto autos coche coches vehículo vehículos son es el la de en y o un me mi al se su sus".split(
    " ",
  ),
);
export function retrievalTerms(question: string) {
  return [...new Set(question.toLocaleLowerCase("es").match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) ?? [])]
    .filter((t) => t.length >= 2 && !stop.has(t))
    .slice(0, 3)
    .map((t) => t.slice(0, 80));
}
export type AdvisorCitation = {
  kind: "article" | "vehicle";
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  revisionId: string;
  extract: string;
};
export interface AdvisorResponse {
  status: "answered" | "abstained";
  message: string;
  citations: AdvisorCitation[];
  model: "internal-extractive";
  modelCostMinor: 0;
  retrievals: number;
}
// A future generative provider must return supported citations and reserve its budget
// through operations before invocation. No implementation is enabled in this phase.
export interface CitedGenerationProvider {
  generate(input: {
    question: string;
    evidence: AdvisorCitation[];
    maxOutputTokens: number;
  }): Promise<{
    text: string;
    citationIds: string[];
    inputTokens: number;
    outputTokens: number;
    costMinor: number;
  }>;
}
export interface NewsletterProvider {
  readonly ready: boolean;
  requestDoubleOptIn(input: {
    email: string;
    consentVersion: string;
    confirmedConsent: true;
  }): Promise<{ state: "pending_confirmation" }>;
  // Activation requires verified sender, privacy/retention policy, signed expiring
  // confirmation and unsubscribe URLs, idempotent delivery and webhook verification.
}
export const newsletterConsentSchema = z
  .object({
    email: z.string().trim().email().max(254),
    consent: z.literal(true),
    consentVersion: z.literal("newsletter-v1"),
  })
  .strict();
