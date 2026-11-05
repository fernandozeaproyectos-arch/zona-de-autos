import type { Pool, PoolClient } from "pg";
import { CmsError, getCmsPool, transaction } from "../cms/database.server.ts";
import {
  publicArticleSelect,
  projectPublicArticle,
  articleCardProjection,
  type PublicRow,
} from "../magazine/public.server.ts";
import { publishedVehicles, type PublishedVehicle } from "../vehicles/visibility.server.ts";
import { comparisonInput, rawValues, searchSchema, searchTypes, fold } from "./model.ts";
import { compareVehicles } from "./compare.ts";
const PAGE = 12,
  SCAN = 2048;
const vehicleTree = `WITH RECURSIVE tree AS (
 SELECT e.id,e.parent_id,e.kind,ARRAY[v.document->>'name'] AS names FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id JOIN vehicle_revisions v ON v.id=r.published_revision_id WHERE e.kind='brand'
 UNION ALL SELECT e.id,e.parent_id,e.kind,t.names||(v.document->>'name') FROM vehicle_entities e JOIN tree t ON e.parent_id=t.id JOIN vehicle_records r ON r.entity_id=e.id JOIN vehicle_revisions v ON v.id=r.published_revision_id
)`;
const foldedSql = (value: string) => `translate(lower(${value}),'áéíóúüñ','aeiouun')`;
async function matchingVehicles(c: PoolClient, q: string) {
  const rows = (
    await c.query<{ id: string }>(
      `${vehicleTree} SELECT id FROM tree WHERE to_tsvector('spanish',array_to_string(names,' ')) @@ plainto_tsquery('spanish',$1) OR strpos(${foldedSql("array_to_string(names,' ')")},$2)>0 ORDER BY id LIMIT $3`,
      [q, fold(q), SCAN + 1],
    )
  ).rows;
  const partial = rows.length > SCAN,
    visible: PublishedVehicle[] = [];
  for (let i = 0; i < Math.min(rows.length, SCAN); i += 128)
    visible.push(
      ...(await publishedVehicles(
        c,
        rows.slice(i, Math.min(i + 128, SCAN)).map((r) => r.id),
      )),
    );
  return { visible, partial };
}
export async function searchPublic(raw: unknown, database?: Pool) {
  const parsed = rawValues(raw, ["q", "type", "page"]),
    v = parsed.values;
  const validated = searchSchema.safeParse({
    q: v["q"] ?? "",
    type: v["type"] ?? "all",
    page: v["page"] ?? 1,
  });
  const empty = {
    q: v["q"] ?? "",
    type: v["type"] ?? "all",
    page: Number(v["page"] ?? 1),
    articles: [] as ReturnType<typeof articleCardProjection>[],
    vehicles: [] as {
      id: string;
      name: string;
      kind: PublishedVehicle["kind"];
      path: string;
      parents: string[];
    }[],
    hasMore: false,
    partial: false,
  };
  if (
    !v["q"] &&
    !parsed.errors.length &&
    searchTypes.includes((v["type"] ?? "all") as (typeof searchTypes)[number]) &&
    /^(?:[1-9]|1\d|2[0-5])$/.test(v["page"] ?? "1")
  )
    return { ...empty, status: "needs_query" as const, errors: [] };
  if (!validated.success || parsed.errors.length)
    return {
      ...empty,
      status: "invalid" as const,
      errors: [
        ...parsed.errors,
        ...(!validated.success ? validated.error.issues.map((i) => i.message) : []),
      ],
    };
  const input = validated.data;
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const matches = await matchingVehicles(c, input.q),
        ids = matches.visible.map((v) => v.id),
        offset = (input.page - 1) * PAGE;
      const sql = `${publicArticleSelect} AND (to_tsvector('spanish',editorial_article_search_text(r.document)) @@ plainto_tsquery('spanish',$1) OR strpos(${foldedSql("r.document->>'title'")},$2)>0 OR EXISTS(SELECT 1 FROM vehicle_article_links l WHERE l.revision_id=r.id AND l.entity_id=ANY($3::uuid[]))) ORDER BY ts_rank(to_tsvector('spanish',editorial_article_search_text(r.document)),plainto_tsquery('spanish',$1)) DESC,a.published_at DESC,a.id DESC LIMIT $4 OFFSET $5`;
      const articles = ["all", "articles"].includes(input.type)
        ? (await c.query<PublicRow>(sql, [input.q, fold(input.q), ids, PAGE + 1, offset])).rows
            .map(projectPublicArticle)
            .filter((a): a is NonNullable<typeof a> => a !== null)
            .map(articleCardProjection)
        : [];
      const kinds =
        input.type === "brands"
          ? ["brand"]
          : input.type === "models"
            ? ["model"]
            : input.type === "variants"
              ? ["variant"]
              : input.type === "articles"
                ? []
                : ["brand", "model", "generation", "variant"];
      const vehicles = matches.visible
        .filter((v) => kinds.includes(v.kind))
        .sort((a, b) => a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id))
        .slice(offset, offset + PAGE + 1)
        .map((v) => ({
          id: v.id,
          name: v.name,
          kind: v.kind,
          path: v.path,
          parents: v.parents.map((p) => p.name),
        }));
      return {
        ...empty,
        ...input,
        status: "ready" as const,
        errors: [],
        articles: articles.slice(0, PAGE),
        vehicles: vehicles.slice(0, PAGE),
        hasMore: articles.length > PAGE || vehicles.length > PAGE,
        partial:
          matches.partial ||
          (input.page === 25 && (articles.length > PAGE || vehicles.length > PAGE)),
      };
    });
  } catch (error) {
    return {
      ...empty,
      status:
        error instanceof CmsError && error.code === "NOT_CONFIGURED"
          ? ("unconfigured" as const)
          : ("unavailable" as const),
      errors: ["No podemos consultar el buscador ahora. Inténtalo de nuevo más tarde."],
    };
  }
}
export async function publicComparison(raw: unknown, database?: Pool) {
  const parsed = comparisonInput(raw),
    empty = {
      input: parsed.input,
      values: parsed.values,
      vehicles: [] as PublishedVehicle[],
      rows: [] as ReturnType<typeof compareVehicles>,
      missing: [] as string[],
    };
  if (!parsed.input || parsed.errors.length)
    return { ...empty, status: "invalid" as const, errors: parsed.errors };
  const input = parsed.input;
  if (!input.ids.length) return { ...empty, status: "needs_selection" as const, errors: [] };
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const found = await publishedVehicles(c, input.ids),
        vehicles = input.ids.flatMap((id) => found.filter((v) => v.id === id)),
        missing = input.ids.filter(
          (id) => !vehicles.some((v) => v.id === id && v.kind === "variant"),
        );
      if (missing.length)
        return {
          ...empty,
          vehicles,
          missing,
          status: "missing" as const,
          errors: [
            "Una selección no es una versión pública verificable. Quítala o elige otra; no se sustituye por otro vehículo.",
          ],
        };
      return {
        ...empty,
        vehicles,
        status:
          vehicles.length < 2
            ? ("needs_selection" as const)
            : input.year === null
              ? ("needs_scope" as const)
              : ("ready" as const),
        rows: compareVehicles(vehicles, input),
        errors: [],
      };
    });
  } catch (error) {
    return {
      ...empty,
      status:
        error instanceof CmsError && error.code === "NOT_CONFIGURED"
          ? ("unconfigured" as const)
          : ("unavailable" as const),
      errors: ["No podemos consultar las versiones ahora. La selección de la URL se conserva."],
    };
  }
}
