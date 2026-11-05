import { z } from "zod";
export const categories = [
  "automotive",
  "mechanics",
  "design",
  "electrification",
  "technology",
  "connectors",
  "attribution",
  "narrative",
  "mexican",
  "prohibited",
] as const;
export const categoryLabels: Record<(typeof categories)[number], string> = {
  automotive: "Automoción",
  mechanics: "Mecánica",
  design: "Diseño",
  electrification: "Electrificación",
  technology: "Tecnología",
  connectors: "Conectores",
  attribution: "Verbos de atribución",
  narrative: "Estructuras narrativas",
  mexican: "Regionalismos mexicanos",
  prohibited: "Expresiones prohibidas",
};
export const contexts = [
  "general",
  "comparison",
  "specification",
  "performance",
  "pricing",
  "charging",
  "attribution",
  "chronology",
  "contrast",
  "cause",
  "safety",
  "accident",
  "litigation",
  "recall",
  "quote",
] as const;
export const roles = [
  "addition",
  "contrast",
  "cause",
  "consequence",
  "condition",
  "sequence",
  "attribution_neutral",
  "certainty",
  "uncertainty",
  "vehicle_generic",
  "other",
] as const;
const text = (n: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .transform((v) => v.normalize("NFC"));
export const alternativeSchema = z
  .object({
    term: text(100),
    meaning: z.enum(roles),
    contexts: z.array(z.enum(contexts)).min(1).max(15),
    forbiddenContexts: z.array(z.enum(contexts)).max(15),
    explanation: text(400),
  })
  .strict();
export const termSchema = z
  .object({
    lemma: text(100),
    definition: text(1500),
    category: z.enum(categories),
    meaning: z.enum(roles),
    synonyms: z.array(alternativeSchema).max(12),
    examples: z.array(text(400)).min(1).max(10),
    forbiddenContexts: z.array(text(200)).max(15),
    technicalLevel: z.enum(["basic", "intermediate", "advanced"]),
    region: z.enum(["MX", "neutral", "ES", "AR", "CO"]),
    protected: z.boolean(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.category === "prohibited" && v.synonyms.length)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Una expresión prohibida no admite sustitución automática.",
      });
    if (new Set(v.synonyms.map((s) => s.term.toLocaleLowerCase("es"))).size !== v.synonyms.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "No repitas alternativas." });
  });
export const guideSchema = z
  .object({
    title: text(160),
    region: z.literal("MX"),
    sections: z
      .array(z.object({ heading: text(120), rules: z.array(text(500)).min(1).max(15) }).strict())
      .min(1)
      .max(15),
  })
  .strict();
export type Term = z.infer<typeof termSchema>;
export type Alternative = z.infer<typeof alternativeSchema>;
export type Guide = z.infer<typeof guideSchema>;
export const reviewStates = ["draft", "pending_review", "approved", "archived"] as const;
export interface GlossaryRecord {
  id: string;
  kind: "term" | "guide";
  category: string;
  region: string;
  state: (typeof reviewStates)[number];
  lock_version: number;
  current_revision_id: string;
  approved_revision_id: string | null;
  data: Term | Guide;
  revision_number: number;
  reviewed_at: string | null;
}
export interface RecordDetail {
  record: GlossaryRecord;
  revisions: {
    id: string;
    revision_number: number;
    data: Term | Guide;
    change_note: string;
    created_at: string;
    import_id: string | null;
  }[];
  reviews: {
    id: string;
    decision: string;
    reason: string;
    reviewed_at: string;
    actor_name: string | null;
    revision_id: string;
  }[];
}
export const analysisSchema = z
  .object({
    text: z.string().max(20000),
    context: z.enum(contexts),
    region: z.enum(["MX", "neutral"]),
    origin: z.enum(["own_draft", "third_party", "unknown"]),
    protectedRanges: z
      .array(
        z
          .object({
            start: z.number().int().min(0),
            end: z.number().int().positive(),
            kind: z.enum(["quote", "proper_name", "technical", "unit", "figure", "fact"]),
          })
          .strict(),
      )
      .max(200),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.protectedRanges.some((r) => r.end > v.text.length || r.start >= r.end))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Rango protegido inválido." });
  });
export type AnalysisInput = z.infer<typeof analysisSchema>;
export interface ActiveTerm {
  id: string;
  revisionId: string;
  data: Term;
}
export interface GlossaryAnalysis {
  text: string;
  changed: false;
  guideRevisionId: string | null;
  termsRevisionIds: string[];
  suggestions: {
    start: number;
    end: number;
    lemma: string;
    alternative: string;
    explanation: string;
    recordId: string;
    revisionId: string;
    reviewRequired: true;
  }[];
  issues: { start: number; end: number; lemma: string; reason: string; protected: boolean }[];
  truncated: boolean;
  notice: string;
}
export const importSchema = z
  .object({
    schemaVersion: z.literal(1),
    source: z
      .object({ label: text(160), license: text(300), authorizationNote: text(1000) })
      .strict(),
    terms: z.array(termSchema).min(1).max(100),
  })
  .strict();
