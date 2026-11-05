import { affiliateSchema } from "../business/model.ts";
import { seoMetadataSchema } from "../seo/model.ts";
import { z } from "zod";

export const roles = [
  "superadministrador",
  "administrador",
  "editor",
  "redactor",
  "colaborador",
] as const;
export type Role = (typeof roles)[number];
export interface Actor {
  id: string;
  displayName: string;
  role: Role;
}
export const states = [
  "draft",
  "requires_verification",
  "approved",
  "scheduled",
  "published",
  "archived",
] as const;
export type ArticleState = (typeof states)[number];
export const stateLabels: Record<ArticleState, string> = {
  draft: "Borrador",
  requires_verification: "Requiere verificación",
  approved: "Aprobado",
  scheduled: "Programado",
  published: "Publicado",
  archived: "Archivado",
};
const text = z.string().trim().min(1).max(10000);
export const articleFormats = [
  "noticia",
  "reportaje",
  "analisis",
  "ranking",
  "guia",
  "entrevista",
  "comparativa",
  "patrocinado",
] as const;
export type ArticleFormat = (typeof articleFormats)[number];
export const formatLabels: Record<ArticleFormat, string> = {
  noticia: "Noticia",
  reportaje: "Reportaje",
  analisis: "Análisis",
  ranking: "Ranking",
  guia: "Guía",
  entrevista: "Entrevista",
  comparativa: "Comparativa",
  patrocinado: "Contenido patrocinado",
};
export const blockLabels = {
  paragraph: "Párrafo",
  heading: "Subtítulo",
  list: "Lista",
  quote: "Cita",
  image: "Imagen",
  video: "Video",
  qa: "Pregunta y respuesta",
  step: "Paso",
  ranking: "Ranking",
  comparison: "Tabla comparativa",
} as const;
export const blockSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("paragraph"), text }).strict(),
    z
      .object({
        type: z.literal("heading"),
        text: text.max(200),
        level: z.union([z.literal(2), z.literal(3)]),
      })
      .strict(),
    z.object({ type: z.literal("list"), items: z.array(text.max(1000)).min(1).max(30) }).strict(),
    z.object({ type: z.literal("quote"), text, attribution: z.string().trim().max(200) }).strict(),
    z.object({ type: z.literal("image"), mediaId: z.string().uuid() }).strict(),
    z.object({ type: z.literal("video"), mediaId: z.string().uuid() }).strict(),
    z.object({ type: z.literal("qa"), question: text.max(1000), answer: text }).strict(),
    z.object({ type: z.literal("step"), title: text.max(200), text }).strict(),
    z
      .object({
        type: z.literal("ranking"),
        items: z
          .array(z.object({ title: text.max(200), text }).strict())
          .min(1)
          .max(30),
      })
      .strict(),
    z
      .object({
        type: z.literal("comparison"),
        caption: text.max(200),
        columns: z.array(text.max(100)).min(2).max(6),
        rows: z
          .array(z.array(text.max(500)).min(2).max(6))
          .min(1)
          .max(30),
      })
      .strict(),
  ])
  .superRefine((block, context) => {
    if (
      block.type === "comparison" &&
      block.rows.some((row) => row.length !== block.columns.length)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La tabla debe tener el mismo número de celdas que columnas.",
      });
    }
  });
export const documentSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    slug: z
      .string()
      .min(1)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    excerpt: z.string().trim().max(350),
    authorId: z.string().uuid(),
    categoryId: z.string().uuid(),
    tagIds: z.array(z.string().uuid()).max(20),
    sourceIds: z.array(z.string().uuid()).max(30),
    vehicleIds: z.array(z.string().uuid()).max(20).optional(),
    affiliate: affiliateSchema.optional(),
    rankingMethodology: z
      .object({
        criteria: z.string().trim().min(10).max(1500),
        scope: z.string().trim().min(10).max(1000),
        asOf: z.string().date(),
        limitations: z.string().trim().min(10).max(1000),
      })
      .strict()
      .optional(),
    seo: seoMetadataSchema.optional(),
    updateNote: z.string().trim().max(600).optional(),
    blocks: z.array(blockSchema).max(100),
    format: z.enum(articleFormats).optional(),
    coverMediaId: z.string().uuid().optional(),
    keyPoints: z.array(text.max(300)).max(8).optional(),
    sponsor: z
      .object({
        name: text.max(120),
        url: z
          .string()
          .url()
          .max(2048)
          .refine((value) => {
            const url = new URL(value);
            return url.protocol === "https:" && !url.username && !url.password;
          })
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ArticleDocument = z.infer<typeof documentSchema>;
export type Block = z.infer<typeof blockSchema>;
export interface ArticleSummary {
  id: string;
  slug: string;
  state: ArticleState;
  lock_version: number;
  title: string;
  updated_at: string;
  owner_id: string;
}
export interface Revision {
  id: string;
  version: number;
  document: ArticleDocument;
  created_at: string;
  created_by: string;
}
export interface AuditEvent {
  id: string;
  action: string;
  details: Record<string, unknown>;
  occurred_at: string;
  actor_name: string;
}
export interface ArticleDetail extends ArticleSummary {
  current_revision_id: string;
  approved_revision_id: string | null;
  published_revision_id: string | null;
  scheduled_at: string | null;
  revision: Revision;
  history: Revision[];
  audit: AuditEvent[];
}
export interface Term {
  id: string;
  kind: "category" | "tag";
  name: string;
  slug: string;
}
export interface Author {
  id: string;
  user_id: string;
  name: string;
  bio: string;
}
export interface Source {
  id: string;
  title: string;
  url: string;
  license: string;
  verified: boolean;
}
export interface Media {
  id: string;
  url: string;
  alt: string;
  license: string;
  attribution: string;
  mime_type: string;
  captions_url?: string | null;
  width?: number | null;
  height?: number | null;
  responsive_variants?: import("../seo/media").ImageVariant[];
}
export interface References {
  terms: Term[];
  authors: Author[];
  sources: Source[];
  media: Media[];
}
export const isReviewer = (role: Role) =>
  ["superadministrador", "administrador", "editor"].includes(role);

export const auditLabels: Record<string, string> = {
  draft_created: "Borrador creado",
  revision_saved: "Nueva versión guardada",
  state_draft: "Devuelto a borrador",
  state_requires_verification: "Enviado a verificación",
  state_approved: "Revisión aprobada",
  state_scheduled: "Publicación programada",
  state_published: "Revisión publicada",
  state_archived: "Artículo archivado",
  scheduled_published: "Publicación programada completada",
  quality_run: "Control de calidad ejecutado",
  quality_approve: "Control de calidad aprobado por una persona",
  quality_reject: "Rechazado para corrección",
  quality_context_changed: "Contexto factual actualizado",
  quality_section_corrected: "Sección corregida con nueva revisión",
  quality_regeneration_blocked: "Regeneración bloqueada: sin proveedor",
  scheduled_quality_blocked: "Publicación programada bloqueada por verificación",
};
