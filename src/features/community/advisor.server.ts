import type { Pool } from "pg";
import { transaction, CmsError } from "../cms/database.server.ts";
import { searchPublic } from "../tools/search.server.ts";
import {
  publicArticleSelect,
  projectPublicArticle,
  type PublicRow,
} from "../magazine/public.server.ts";
import { publishedVehicles } from "../vehicles/visibility.server.ts";
import {
  questionSchema,
  retrievalTerms,
  favoritesSchema,
  type AdvisorResponse,
  type AdvisorCitation,
} from "./model.ts";
import { consume } from "./service.server.ts";
export async function advise(db: Pool, hash: string, raw: unknown): Promise<AdvisorResponse> {
  const { question } = questionSchema.parse(raw);
  await consume(db, hash, "advisor");
  const terms = retrievalTerms(question),
    articles = new Set<string>(),
    vehicles = new Set<string>();
  for (const q of terms) {
    const r = await searchPublic({ q, type: "all" }, db);
    if (r.status !== "ready")
      throw new CmsError(
        503,
        "UNAVAILABLE",
        "No se pudo consultar el contenido interno. Intenta más tarde.",
      );
    r.articles.slice(0, 3).forEach((a) => articles.add(a.id));
    r.vehicles.slice(0, 3).forEach((v) => vehicles.add(v.id));
  }
  const citations = await transaction(db, async (c) => {
    await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const found: AdvisorCitation[] = [];
    if (articles.size) {
      const rows = (
        await c.query<PublicRow & { revision_id: string }>(
          `${publicArticleSelect.replace("SELECT a.id,", "SELECT a.published_revision_id AS revision_id,a.id,")} AND a.id=ANY($1::uuid[]) ORDER BY a.published_at DESC,a.id LIMIT 3`,
          [[...articles]],
        )
      ).rows;
      for (const row of rows) {
        const a = projectPublicArticle(row);
        if (a)
          found.push({
            kind: "article",
            id: a.id,
            title: a.title,
            url: `/articulos/${a.slug}`,
            publishedAt: a.modifiedAt ?? a.publishedAt,
            revisionId: row.revision_id,
            extract: a.excerpt.slice(0, 350),
          });
      }
    }
    for (const v of (await publishedVehicles(c, [...vehicles])).slice(0, 3))
      found.push({
        kind: "vehicle",
        id: v.id,
        title: v.name,
        url: v.path,
        publishedAt: v.updatedAt,
        revisionId: v.revisionId,
        extract:
          v.document.summary.slice(0, 350) || "Ficha publicada: consulta sus datos y procedencia.",
      });
    return found;
  });
  return {
    status: citations.length ? "answered" : "abstained",
    message: citations.length
      ? "Encontré estas fuentes internas relacionadas. Los extractos son del contenido publicado; no determinan cuál vehículo debes comprar. Consulta las fichas para comprobar país, año y vigencia de precios."
      : "No tengo evidencia interna publicada suficiente para responder. No puedo recomendar un vehículo ni estimar un precio con estos datos. Prueba una marca, modelo o tema concreto.",
    citations,
    model: "internal-extractive",
    modelCostMinor: 0,
    retrievals: terms.length,
  };
}
export async function resolveFavorites(db: Pool, raw: unknown) {
  const ids = favoritesSchema.parse(raw);
  return transaction(db, async (c) => {
    await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const result: { kind: "article" | "vehicle"; id: string; title: string; url: string }[] = [];
    const articleIds = ids.filter((i) => i.kind === "article").map((i) => i.id);
    if (articleIds.length)
      for (const row of (
        await c.query<PublicRow>(`${publicArticleSelect} AND a.id=ANY($1::uuid[])`, [articleIds])
      ).rows) {
        const a = projectPublicArticle(row);
        if (a)
          result.push({ kind: "article", id: a.id, title: a.title, url: `/articulos/${a.slug}` });
      }
    for (const v of await publishedVehicles(
      c,
      ids.filter((i) => i.kind === "vehicle").map((i) => i.id),
    ))
      result.push({ kind: "vehicle", id: v.id, title: v.name, url: v.path });
    return {
      items: result,
      unavailable: ids.filter((i) => !result.some((r) => r.id === i.id && r.kind === i.kind))
        .length,
    };
  });
}
