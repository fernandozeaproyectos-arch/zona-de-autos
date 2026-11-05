import { articleHasContent } from "../seo/model.ts";
import { publishedVehicleLinks } from "../vehicles/visibility.server.ts";
import type { Pool, PoolClient } from "pg";
import { getCmsPool, CmsError, transaction } from "../cms/database.server.ts";
import { documentSchema, type ArticleDocument, type Block } from "../cms/model.ts";
import { editorialAreas } from "../navigation/areas.ts";
import { createLogger } from "../../infrastructure/logger.ts";
import {
  emptyHomepage,
  publicModule,
  type PublicArticle,
  type PublicMedia,
  type HomepageData,
  type HomepageModule,
  type ArticleResult,
  type ArticleListing,
  type ModuleId,
} from "./model.ts";
const log = createLogger((line) => console.error(line));
type Database = Pool | PoolClient;
export interface PublicRow {
  id: string;
  published_slug: string;
  published_at: Date;
  first_published_at: Date | null;
  document: ArticleDocument;
  author_name: string;
  author_bio: string;
  category_name: string;
  category_slug: string;
  tags: { name: string; slug: string }[];
  sources: { title: string; url: string }[];
  media: PublicMedia[];
}
const select = `SELECT a.id,a.published_slug,a.published_at,a.first_published_at,r.document,
 au.name AS author_name,au.bio AS author_bio,c.name AS category_name,c.slug AS category_slug,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('name',t.name,'slug',t.slug)) FROM cms_revision_terms rt JOIN cms_terms t ON t.id=rt.term_id WHERE rt.revision_id=r.id),'[]') AS tags,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('title',s.title,'url',s.url)) FROM cms_revision_sources rs JOIN cms_sources s ON s.id=rs.source_id WHERE rs.revision_id=r.id AND s.verified),'[]') AS sources,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',m.id,'url',m.url,'alt',m.alt,'attribution',m.attribution,'license',m.license,'mimeType',m.mime_type,'captionsUrl',m.captions_url,'width',m.width,'height',m.height,'responsiveVariants',m.responsive_variants)) FROM cms_revision_media rm JOIN cms_media m ON m.id=rm.media_id WHERE rm.revision_id=r.id),'[]') AS media
 FROM cms_articles a JOIN cms_revisions r ON r.id=a.published_revision_id
 JOIN cms_authors au ON au.id=r.author_id JOIN cms_terms c ON c.id=r.category_id
 WHERE a.published_revision_id IS NOT NULL AND a.published_slug IS NOT NULL
 AND EXISTS(SELECT 1 FROM cms_revision_sources rs WHERE rs.revision_id=r.id)
 AND NOT EXISTS(SELECT 1 FROM cms_revision_sources rs JOIN cms_sources s ON s.id=rs.source_id WHERE rs.revision_id=r.id AND (NOT s.verified OR length(trim(s.license))=0))`;
function words(block: Block): string {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "quote":
    case "step":
      return block.text;
    case "list":
      return block.items.join(" ");
    case "qa":
      return `${block.question} ${block.answer}`;
    case "ranking":
      return block.items.map((item) => `${item.title} ${item.text}`).join(" ");
    case "comparison":
      return block.rows.flat().join(" ");
    default:
      return "";
  }
}
export function projectPublicArticle(row: PublicRow): PublicArticle | null {
  const parsed = documentSchema.safeParse(row.document);
  if (!parsed.success) return null;
  const doc = parsed.data;
  const format = doc.format ?? "noticia";
  if (format === "patrocinado" && !doc.sponsor?.name) return null;
  return {
    id: row.id,
    slug: row.published_slug,
    title: doc.title,
    excerpt: doc.excerpt,
    format,
    publishedAt: (row.first_published_at ?? row.published_at).toISOString(),
    modifiedAt: row.published_at.toISOString(),
    ...(doc.updateNote ? { updateNote: doc.updateNote } : {}),
    ...(doc.seo ? { seo: doc.seo } : {}),
    indexable: articleHasContent(doc) && !doc.seo?.excludeFromIndex,
    socialImage: row.media.find((m) => m.id === doc.seo?.socialMediaId) ?? null,
    author: { name: row.author_name, bio: row.author_bio },
    category: { name: row.category_name, slug: row.category_slug },
    tags: row.tags,
    sources: row.sources,
    media: row.media,
    blocks: doc.blocks,
    keyPoints: doc.keyPoints ?? [],
    ...(doc.affiliate?.authorized ? { affiliate: doc.affiliate } : {}),
    ...(doc.rankingMethodology ? { rankingMethodology: doc.rankingMethodology } : {}),
    sponsor:
      format === "patrocinado" && doc.sponsor
        ? { name: doc.sponsor.name, ...(doc.sponsor.url ? { url: doc.sponsor.url } : {}) }
        : null,
    cover: row.media.find((media) => media.id === doc.coverMediaId) ?? null,
    readingMinutes: Math.max(
      1,
      Math.ceil(doc.blocks.map(words).join(" ").trim().split(/\s+/).filter(Boolean).length / 200),
    ),
  };
}
export function articleCardProjection(a: PublicArticle): PublicArticle {
  return {
    ...a,
    blocks: [],
    media: a.media.filter((m) => m.mimeType.startsWith("video/")),
    sources: [],
    keyPoints: [],
  };
}
export async function homepageModules(db: Database): Promise<HomepageModule[]> {
  const result = await db.query(
    "SELECT m.*, COALESCE(array_agg(s.article_id ORDER BY s.position) FILTER (WHERE s.article_id IS NOT NULL),'{}') AS article_ids FROM cms_home_modules m LEFT JOIN cms_home_slots s ON s.module_id=m.id GROUP BY m.id ORDER BY m.position,m.id",
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    position: row.position,
    enabled: row.enabled,
    mode: row.mode,
    lock_version: row.lock_version,
    articleIds: row.article_ids,
  }));
}
const automaticFilters: Record<ModuleId, string> = {
  hero: "TRUE",
  latest: "TRUE",
  selection: "FALSE",
  launches: "c.slug='nuevos-modelos'",
  technology: "c.slug='tecnologia'",
  stories: "c.slug IN ('cultura','estilo-de-vida')",
  comparisons: "(r.document->>'format'='comparativa' OR c.slug='pruebas-y-comparativas')",
  guides: "(r.document->>'format'='guia' OR c.slug='guias')",
  videos:
    "EXISTS(SELECT 1 FROM jsonb_array_elements(r.document->'blocks') b WHERE b->>'type'='video')",
  ia: "FALSE",
};
export async function publicHomepage(database?: Pool): Promise<HomepageData> {
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const modules = await homepageModules(c);
      const sections: HomepageData["sections"] = [];
      for (const module of modules) {
        if (!module.enabled) continue;
        const limit = module.id === "hero" ? 1 : module.mode === "manual" ? 8 : 6;
        if (module.id === "ia") {
          sections.push({ module: publicModule(module), articles: [] });
          continue;
        }
        const result =
          module.mode === "manual"
            ? await c.query<PublicRow>(
                `${select} AND a.id=ANY($1::uuid[]) ORDER BY array_position($1::uuid[],a.id) LIMIT $2`,
                [module.articleIds, limit],
              )
            : await c.query<PublicRow>(
                `${select} AND ${automaticFilters[module.id]} ORDER BY a.published_at DESC,a.id DESC LIMIT $1`,
                [limit],
              );
        sections.push({
          module: publicModule(module),
          articles: result.rows
            .map(projectPublicArticle)
            .filter((article): article is PublicArticle => article !== null)
            .map(articleCardProjection),
        });
      }
      return { status: "ready", sections };
    });
  } catch (error) {
    if (error instanceof CmsError && error.code === "NOT_CONFIGURED")
      return emptyHomepage("unconfigured");
    log("service_unavailable");
    return emptyHomepage("unavailable");
  }
}
export async function publicArticleBySlug(slug: string, database?: Pool): Promise<ArticleResult> {
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const row = (
        await c.query<PublicRow>(
          `${select} AND a.id=(SELECT article_id FROM cms_article_paths WHERE slug=$1)`,
          [slug],
        )
      ).rows[0];
      if (!row) return { status: "not_found" };
      const article = projectPublicArticle(row);
      if (!article) return { status: "not_found" };
      if (article.slug !== slug) return { status: "redirect", slug: article.slug };
      article.vehicles = await publishedVehicleLinks(c, row.document.vehicleIds ?? []);
      const visibleVehicleIds = article.vehicles.map((v) => v.id);
      const related = (
        await c.query<PublicRow & { vehicle_match: boolean; tag_match: boolean }>(
          `${select}
      AND a.id<>$1 AND (c.slug=$2 OR EXISTS(SELECT 1 FROM vehicle_article_links l WHERE l.revision_id=r.id AND l.entity_id=ANY($3::uuid[])) OR EXISTS(SELECT 1 FROM cms_revision_terms t JOIN cms_revision_terms mine ON mine.term_id=t.term_id WHERE t.revision_id=r.id AND mine.revision_id=(SELECT published_revision_id FROM cms_articles WHERE id=$1)))
      ORDER BY EXISTS(SELECT 1 FROM vehicle_article_links l WHERE l.revision_id=r.id AND l.entity_id=ANY($3::uuid[])) DESC,
      (SELECT count(*) FROM cms_revision_terms t JOIN cms_revision_terms mine ON mine.term_id=t.term_id WHERE t.revision_id=r.id AND mine.revision_id=(SELECT published_revision_id FROM cms_articles WHERE id=$1)) DESC,(c.slug=$2) DESC,a.published_at DESC,a.id DESC LIMIT 3`,
          [article.id, article.category.slug, visibleVehicleIds],
        )
      ).rows
        .map(projectPublicArticle)
        .filter((a): a is PublicArticle => a !== null)
        .map(articleCardProjection);
      return { status: "found", article, related };
    });
  } catch {
    log("service_unavailable");
    return { status: "unavailable" };
  }
}
export async function publicListing(
  category: string | null,
  page = 1,
  database?: Pool,
): Promise<ArticleListing> {
  const fallback: ArticleListing = {
    status: "ready",
    title: category
      ? (editorialAreas.find((area) => area.id === category)?.name ?? "Sección")
      : "Todas las publicaciones",
    category,
    page,
    hasMore: false,
    articles: [],
    found: !category || editorialAreas.some((area) => area.id === category),
  };
  try {
    const db = database ?? getCmsPool();
    if (category) {
      const row = (
        await db.query<{ name: string }>(
          "SELECT name FROM cms_terms WHERE slug=$1 AND kind='category'",
          [category],
        )
      ).rows[0];
      if (!row) return { ...fallback, found: false };
      fallback.title = row.name;
      fallback.found = true;
    }
    const result = await db.query<PublicRow>(
      `${select} AND ($1::text IS NULL OR c.slug=$1) ORDER BY a.published_at DESC,a.id DESC LIMIT 25 OFFSET $2`,
      [category, (page - 1) * 24],
    );
    return {
      ...fallback,
      articles: result.rows
        .slice(0, 24)
        .map(projectPublicArticle)
        .filter((item): item is PublicArticle => item !== null)
        .map(articleCardProjection),
      hasMore: result.rows.length > 24,
    };
  } catch (error) {
    return {
      ...fallback,
      status:
        error instanceof CmsError && error.code === "NOT_CONFIGURED" && fallback.found
          ? "unconfigured"
          : "unavailable",
    };
  }
}

// Uses only the immutable associations of the PUBLIC revision. Draft links never leak.
export async function publicArticlesForVehicles(
  db: Database,
  ids: string[],
): Promise<PublicArticle[]> {
  return (
    await db.query<PublicRow>(
      `${select} AND EXISTS(SELECT 1 FROM vehicle_article_links l WHERE l.revision_id=r.id AND l.entity_id=ANY($1::uuid[])) ORDER BY a.published_at DESC,a.id DESC LIMIT 6`,
      [ids],
    )
  ).rows
    .map(projectPublicArticle)
    .filter((a): a is PublicArticle => a !== null)
    .map(articleCardProjection);
}

export async function publicArticleCount(db: Database) {
  return Number((await db.query(`SELECT count(*) AS n FROM (${select}) eligible`)).rows[0].n);
}
export async function publicArticleSitemapPage(db: Database, offset: number, limit: number) {
  return (
    await db.query<PublicRow>(`${select} ORDER BY a.id LIMIT $1 OFFSET $2`, [limit, offset])
  ).rows
    .map(projectPublicArticle)
    .filter((a): a is PublicArticle => a !== null && a.indexable !== false);
}

// Shared public-only selection for reader tools; never joins the current draft.
export const publicArticleSelect = select;
