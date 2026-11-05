import type { Pool } from "pg";
import { transaction, CmsError } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import { homepageModules } from "./public.server.ts";
import { moduleInput, type ModuleId } from "./model.ts";
export async function homepageAdmin(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    const current = await requireActiveActor(c, actor);
    if (!isReviewer(current.role))
      throw new CmsError(403, "FORBIDDEN", "Solo el equipo revisor puede administrar la portada.");
    return {
      modules: await homepageModules(c),
      articles: (
        await c.query(
          "SELECT a.id,r.document->>'title' AS title,a.published_at,EXISTS(SELECT 1 FROM jsonb_array_elements(r.document->'blocks') b WHERE b->>'type'='video') AS has_video FROM cms_articles a JOIN cms_revisions r ON r.id=a.published_revision_id WHERE a.published_revision_id IS NOT NULL AND (a.id IN (SELECT article_id FROM cms_home_slots) OR a.id IN (SELECT id FROM cms_articles WHERE published_revision_id IS NOT NULL ORDER BY published_at DESC LIMIT 200)) ORDER BY a.published_at DESC",
        )
      ).rows,
    };
  });
}
export async function saveHomepageModule(db: Pool, actor: Actor, id: ModuleId, input: unknown) {
  const data = moduleInput.parse(input);
  if ((id === "hero" && data.position !== 0) || (id !== "hero" && data.position === 0))
    throw new CmsError(
      400,
      "VALIDATION",
      "El hero ocupa la posición cero; los demás módulos comienzan en uno.",
    );
  if (id === "selection" && data.mode !== "manual")
    throw new CmsError(400, "VALIDATION", "La selección editorial siempre es manual.");
  if (id === "hero" && data.articleIds.length > 1)
    throw new CmsError(400, "VALIDATION", "El hero admite un solo artículo.");
  if (id === "ia" && data.articleIds.length)
    throw new CmsError(400, "VALIDATION", "Zona IA utiliza una llamada informativa, no artículos.");
  if (new Set(data.articleIds).size !== data.articleIds.length)
    throw new CmsError(400, "VALIDATION", "No repitas artículos en el mismo módulo.");
  await transaction(db, async (c) => {
    const current = await requireActiveActor(c, actor);
    if (!isReviewer(current.role))
      throw new CmsError(403, "FORBIDDEN", "No puedes administrar la portada.");
    const old = (await c.query("SELECT * FROM cms_home_modules WHERE id=$1 FOR UPDATE", [id]))
      .rows[0];
    if (!old) throw new CmsError(404, "NOT_FOUND", "Módulo no encontrado.");
    if (old.lock_version !== data.version)
      throw new CmsError(409, "CONFLICT", "El módulo cambió. Recarga antes de guardar.");
    const available = await c.query<{ id: string; has_video: boolean }>(
      "SELECT a.id,EXISTS(SELECT 1 FROM jsonb_array_elements(r.document->'blocks') b WHERE b->>'type'='video') AS has_video FROM cms_articles a JOIN cms_revisions r ON r.id=a.published_revision_id WHERE a.id=ANY($1::uuid[]) AND a.published_revision_id IS NOT NULL",
      [data.articleIds],
    );
    if (available.rowCount !== data.articleIds.length)
      throw new CmsError(400, "VALIDATION", "Selecciona solo artículos con una versión publicada.");
    if (id === "videos" && available.rows.some((article) => !article.has_video))
      throw new CmsError(
        400,
        "VALIDATION",
        "El módulo de videos requiere artículos con video registrado.",
      );
    const previous = (
      await c.query("SELECT article_id FROM cms_home_slots WHERE module_id=$1 ORDER BY position", [
        id,
      ])
    ).rows.map((row) => row.article_id);
    await c.query(
      "UPDATE cms_home_modules SET title=$2,description=$3,position=$4,enabled=$5,mode=$6,lock_version=lock_version+1 WHERE id=$1",
      [id, data.title, data.description, data.position, data.enabled, data.mode],
    );
    await c.query("DELETE FROM cms_home_slots WHERE module_id=$1", [id]);
    for (const [position, articleId] of data.articleIds.entries())
      await c.query("INSERT INTO cms_home_slots(module_id,position,article_id) VALUES($1,$2,$3)", [
        id,
        position,
        articleId,
      ]);
    await recordCmsAudit(c, current, null, null, "homepage_updated", {
      moduleId: id,
      before: {
        title: old.title,
        description: old.description,
        enabled: old.enabled,
        mode: old.mode,
        position: old.position,
        articleIds: previous,
      },
      after: data,
    });
  });
}
