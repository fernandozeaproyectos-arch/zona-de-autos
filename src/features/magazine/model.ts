import { z } from "zod";
import type { ArticleFormat, Block } from "../cms/model";
export const moduleIds = [
  "hero",
  "latest",
  "selection",
  "launches",
  "technology",
  "stories",
  "comparisons",
  "guides",
  "videos",
  "ia",
] as const;
export type ModuleId = (typeof moduleIds)[number];
export interface HomepageModule {
  id: ModuleId;
  title: string;
  description: string;
  position: number;
  enabled: boolean;
  mode: "automatic" | "manual";
  lock_version: number;
  articleIds: string[];
}
export const moduleInput = z
  .object({
    title: z.string().trim().min(1).max(90),
    description: z.string().trim().max(240),
    position: z.number().int().min(0).max(100),
    enabled: z.boolean(),
    mode: z.enum(["automatic", "manual"]),
    articleIds: z.array(z.string().uuid()).max(8),
    version: z.number().int().positive(),
  })
  .strict();
export interface PublicMedia {
  id: string;
  url: string;
  alt: string;
  license: string;
  attribution: string;
  mimeType: string;
  captionsUrl?: string | null;
  width?: number | null;
  height?: number | null;
  responsiveVariants?: import("../seo/media").ImageVariant[];
}
export interface PublicArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  format: ArticleFormat;
  publishedAt: string;
  modifiedAt?: string;
  updateNote?: string;
  seo?: import("../seo/model").SeoMetadata;
  socialImage?: PublicMedia | null;
  indexable?: boolean;
  relatedBecause?: "vehicle" | "tag" | "category";
  author: { name: string; bio: string };
  category: { name: string; slug: string };
  tags: { name: string; slug: string }[];
  blocks: Block[];
  keyPoints: string[];
  affiliate?: import("../cms/model").ArticleDocument["affiliate"];
  rankingMethodology?: import("../cms/model").ArticleDocument["rankingMethodology"];
  sponsor: { name: string; url?: string } | null;
  cover: PublicMedia | null;
  media: PublicMedia[];
  sources: { title: string; url: string }[];
  readingMinutes: number;
  vehicles?: import("../vehicles/visibility.server").VehicleLink[];
}
export type FeedStatus = "ready" | "unconfigured" | "unavailable";
export type PublicHomepageModule = Pick<
  HomepageModule,
  "id" | "title" | "description" | "position" | "enabled"
>;
export const publicModule = ({
  id,
  title,
  description,
  position,
  enabled,
}: HomepageModule): PublicHomepageModule => ({ id, title, description, position, enabled });
export interface HomeSection {
  module: PublicHomepageModule;
  articles: PublicArticle[];
}
export interface HomepageData {
  status: FeedStatus;
  sections: HomeSection[];
}
export interface ArticleListing {
  status: FeedStatus;
  title: string;
  category: string | null;
  page: number;
  hasMore: boolean;
  articles: PublicArticle[];
  found: boolean;
}
export type ArticleResult =
  | { status: "found"; article: PublicArticle; related: PublicArticle[] }
  | { status: "redirect"; slug: string }
  | { status: "not_found" | "unavailable" };
export const defaultModules: HomepageModule[] = [
  ["hero", "En portada", "Una mirada al mundo del automóvil.", "manual"],
  ["latest", "Últimas noticias", "Actualidad con contexto y fuentes verificadas.", "automatic"],
  ["selection", "Selección editorial", "Historias elegidas por nuestro equipo.", "manual"],
  ["launches", "Lanzamientos", "Nuevos modelos y novedades de la industria.", "automatic"],
  ["technology", "Tecnología", "Las ideas que transforman la movilidad.", "automatic"],
  [
    "stories",
    "Historias sorprendentes",
    "Personas, cultura y experiencias más allá del asfalto.",
    "automatic",
  ],
  ["comparisons", "Comparativas", "Diferencias, contexto y criterios para decidir.", "automatic"],
  ["guides", "Guías", "Respuestas prácticas para disfrutar el camino.", "automatic"],
  ["videos", "Videos", "Contenido audiovisual publicado por el equipo editorial.", "automatic"],
  [
    "ia",
    "Zona IA",
    "Conoce el espacio que estamos preparando para tus preguntas sobre autos.",
    "manual",
  ],
].map(([id, title, description, mode], position) => ({
  id: id as ModuleId,
  title: title!,
  description: description!,
  position,
  mode: mode as "automatic" | "manual",
  enabled: true,
  articleIds: [],
  lock_version: 0,
}));
export const emptyHomepage = (status: FeedStatus = "unconfigured"): HomepageData => ({
  status,
  sections: defaultModules.map((module) => ({ module: publicModule(module), articles: [] })),
});
export const articleUrl = (slug: string) => `/articulos/${encodeURIComponent(slug)}`;
export const categoryUrl = (slug: string) => `/secciones/${encodeURIComponent(slug)}`;
export const publicationDate = (date: string) =>
  new Date(date).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  });
