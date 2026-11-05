import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import {
  documentEvidence,
  kinds,
  sourceSchema,
  vehicleDocumentSchema,
  type VehicleDocument,
  type VehicleKind,
} from "./model.ts";
import { publishedVehicle, sourceAvailable } from "./visibility.server.ts";
const reason = z.string().trim().min(10).max(1000),
  uuid = z.string().uuid();
const parentKind: Record<string, string> = {
  model: "brand",
  generation: "model",
  variant: "generation",
};
export async function vehicleLock(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(731903837)");
}
async function reviewer(c: PoolClient, actor: Actor) {
  const a = await requireActiveActor(c, actor);
  if (!isReviewer(a.role))
    throw new CmsError(403, "FORBIDDEN", "Se requiere un revisor del catálogo.");
  return a;
}
async function entity(c: PoolClient, actor: Actor, id: string, write = false) {
  const a = await requireActiveActor(c, actor);
  const row = (
    await c.query<{
      id: string;
      kind: VehicleKind;
      parent_id: string | null;
      slug: string;
      owner_id: string;
      lock_version: number;
      current_revision_id: string;
      published_revision_id: string | null;
    }>(
      `SELECT e.*,r.lock_version,r.current_revision_id,r.published_revision_id FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id WHERE e.id=$1 ${write ? "FOR UPDATE OF r" : ""}`,
      [id],
    )
  ).rows[0];
  if (!row) throw new CmsError(404, "NOT_FOUND", "Ficha no encontrada.");
  if (!isReviewer(a.role) && row.owner_id !== a.id)
    throw new CmsError(403, "FORBIDDEN", "No puedes editar esta ficha.");
  return { actor: a, row };
}
function checkVersion(actual: number, expected: number) {
  if (actual !== expected)
    throw new CmsError(409, "CONFLICT", "La ficha cambió. Recarga antes de guardar.");
}
async function validateDocument(
  c: PoolClient,
  kind: VehicleKind,
  doc: VehicleDocument,
  publishing = false,
) {
  if (
    kind !== "variant" &&
    (doc.specifications.length ||
      doc.equipment.length ||
      doc.prices.length ||
      doc.modelYears.length)
  )
    throw new CmsError(
      400,
      "VEHICLE_SCOPE",
      "Especificaciones, equipamiento, precios y años modelo corresponden a una versión concreta; no se heredan entre versiones.",
    );
  const refs = [...new Set(documentEvidence(doc).map((e) => e.sourceRevisionId))];
  const rows = (
    await c.query(
      "SELECT r.id,r.data,s.current_revision_id FROM vehicle_source_revisions r JOIN vehicle_sources s ON s.id=r.source_id WHERE r.id=ANY($1::uuid[]) FOR SHARE OF s",
      [refs],
    )
  ).rows;
  if (rows.length !== refs.length)
    throw new CmsError(400, "VEHICLE_EVIDENCE", "Una fuente referenciada no existe.");
  if (publishing && rows.some((r) => r.current_revision_id !== r.id || !sourceAvailable(r.data)))
    throw new CmsError(
      409,
      "VEHICLE_EVIDENCE",
      "Fuente revocada, expirada o revisada; actualiza la evidencia antes de publicar.",
    );
  if (doc.seo?.socialMediaId && !doc.gallery.some((g) => g.mediaId === doc.seo!.socialMediaId))
    throw new CmsError(
      400,
      "VEHICLE_MEDIA",
      "La imagen social debe estar en la galería verificada de esta ficha.",
    );
  const mediaIds = [...new Set(doc.gallery.map((g) => g.mediaId))];
  const media = (
    await c.query(
      "SELECT id FROM cms_media WHERE id=ANY($1::uuid[]) AND mime_type LIKE 'image/%' AND length(trim(license))>0 FOR SHARE",
      [mediaIds],
    )
  ).rows;
  if (media.length !== mediaIds.length)
    throw new CmsError(
      400,
      "VEHICLE_MEDIA",
      "La galería solo admite imágenes registradas con licencia.",
    );
}
export async function vehicleBoard(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    const a = await requireActiveActor(c, actor);
    return {
      entities: (
        await c.query(
          "SELECT e.id,e.kind,e.slug,e.parent_id,e.owner_id,r.lock_version,r.current_revision_id,r.published_revision_id,v.document->>'name' AS name FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id JOIN vehicle_revisions v ON v.id=r.current_revision_id WHERE ($1::boolean OR e.owner_id=$2) ORDER BY e.created_at DESC LIMIT 200",
          [isReviewer(a.role), a.id],
        )
      ).rows,
      sources: (
        await c.query(
          "SELECT s.id,s.lock_version,r.id AS revision_id,r.version,r.data FROM vehicle_sources s JOIN vehicle_source_revisions r ON r.id=s.current_revision_id ORDER BY r.created_at DESC LIMIT 200",
        )
      ).rows,
      parents: (
        await c.query(
          "SELECT e.id,e.kind,v.document->>'name' AS name FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id JOIN vehicle_revisions v ON v.id=CASE WHEN ($1::boolean OR e.owner_id=$2) THEN r.current_revision_id ELSE r.published_revision_id END WHERE ($1::boolean OR e.owner_id=$2 OR r.published_revision_id IS NOT NULL) ORDER BY e.kind,v.document->>'name' LIMIT 500",
          [isReviewer(a.role), a.id],
        )
      ).rows,
    };
  });
}
export async function vehicleDetail(db: Pool, actor: Actor, id: string) {
  return transaction(db, async (c) => {
    const { row } = await entity(c, actor, id);
    return {
      ...row,
      revisions: (
        await c.query(
          "SELECT id,version,document,change_summary,created_by,created_at FROM vehicle_revisions WHERE entity_id=$1 ORDER BY version DESC",
          [id],
        )
      ).rows,
      reviews: (
        await c.query(
          "SELECT r.id,r.revision_id,r.decision,r.reason,r.occurred_at,u.display_name AS reviewer FROM vehicle_reviews r JOIN cms_users u ON u.id=r.actor_id WHERE entity_id=$1 ORDER BY r.id DESC",
          [id],
        )
      ).rows,
    };
  });
}
export async function saveVehicle(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      id: uuid.optional(),
      version: z.number().int().positive().optional(),
      kind: z.enum(kinds),
      parentId: uuid.nullable(),
      slug: z
        .string()
        .min(1)
        .max(100)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      document: vehicleDocumentSchema,
      reason,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    await vehicleLock(c);
    const a = await requireActiveActor(c, actor);
    let id = data.id;
    if (id) {
      const { row } = await entity(c, a, id, true);
      checkVersion(row.lock_version, data.version ?? 0);
      if (row.kind !== data.kind || row.parent_id !== data.parentId || row.slug !== data.slug)
        throw new CmsError(
          409,
          "VEHICLE_IDENTITY",
          "Jerarquía y slug son identidad estable; crea otra ficha si corresponde a otro vehículo.",
        );
      if (!isReviewer(a.role) && row.published_revision_id)
        throw new CmsError(403, "FORBIDDEN", "Un revisor debe editar una ficha ya publicada.");
    } else {
      if (data.kind === "brand" ? data.parentId !== null : !data.parentId)
        throw new CmsError(400, "VEHICLE_PARENT", "Selecciona el padre correcto.");
      if (data.parentId) {
        const p = (await c.query("SELECT kind FROM vehicle_entities WHERE id=$1", [data.parentId]))
          .rows[0];
        if (!p || p.kind !== parentKind[data.kind])
          throw new CmsError(400, "VEHICLE_PARENT", "Jerarquía inválida.");
      }
      id = (
        await c.query(
          "INSERT INTO vehicle_entities(kind,parent_id,slug,owner_id) VALUES($1,$2,$3,$4) RETURNING id",
          [data.kind, data.parentId, data.slug, a.id],
        )
      ).rows[0].id;
      await c.query("INSERT INTO vehicle_records(entity_id) VALUES($1)", [id]);
    }
    await validateDocument(c, data.kind, data.document);
    const version = Number(
      (
        await c.query(
          "SELECT coalesce(max(version),0)+1 AS n FROM vehicle_revisions WHERE entity_id=$1",
          [id],
        )
      ).rows[0].n,
    );
    const revision = (
      await c.query(
        "INSERT INTO vehicle_revisions(entity_id,version,document,change_summary,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [id, version, JSON.stringify(data.document), data.reason, a.id],
      )
    ).rows[0].id;
    for (const ref of new Set(documentEvidence(data.document).map((e) => e.sourceRevisionId)))
      await c.query(
        "INSERT INTO vehicle_revision_sources(revision_id,source_revision_id) VALUES($1,$2)",
        [revision, ref],
      );
    await c.query(
      "UPDATE vehicle_records SET current_revision_id=$2,lock_version=lock_version+1,updated_at=now() WHERE entity_id=$1",
      [id, revision],
    );
    await recordCmsAudit(c, a, null, null, "vehicle_revision_saved", {
      vehicleId: id,
      revisionId: revision,
      reason: data.reason,
    });
    return { id: id!, revisionId: revision };
  });
}
export async function saveVehicleSource(db: Pool, actor: Actor, input: unknown) {
  const data = z
    .object({
      id: uuid.optional(),
      version: z.number().int().positive().optional(),
      data: sourceSchema,
      reason,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    await vehicleLock(c);
    const a = await reviewer(c, actor);
    let id = data.id;
    if (id) {
      const s = (
        await c.query("SELECT lock_version FROM vehicle_sources WHERE id=$1 FOR UPDATE", [id])
      ).rows[0];
      if (!s) throw new CmsError(404, "NOT_FOUND", "Fuente no encontrada.");
      checkVersion(s.lock_version, data.version ?? 0);
    } else
      id = (await c.query("INSERT INTO vehicle_sources DEFAULT VALUES RETURNING id")).rows[0].id;
    const version = Number(
      (
        await c.query(
          "SELECT coalesce(max(version),0)+1 AS n FROM vehicle_source_revisions WHERE source_id=$1",
          [id],
        )
      ).rows[0].n,
    );
    const revision = (
      await c.query(
        "INSERT INTO vehicle_source_revisions(source_id,version,data,created_by) VALUES($1,$2,$3,$4) RETURNING id",
        [id, version, JSON.stringify(data.data), a.id],
      )
    ).rows[0].id;
    await c.query(
      "UPDATE vehicle_sources SET current_revision_id=$2,lock_version=lock_version+1 WHERE id=$1",
      [id, revision],
    );
    await recordCmsAudit(c, a, null, null, "vehicle_source_revised", {
      sourceId: id,
      revisionId: revision,
      reason: data.reason,
    });
    return { id: id!, revisionId: revision };
  });
}
export async function reviewVehicle(db: Pool, actor: Actor, id: string, input: unknown) {
  const data = z
    .object({
      version: z.number().int().positive(),
      decision: z.enum(["publish", "reject", "withdraw"]),
      reason,
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    await vehicleLock(c);
    const a = await reviewer(c, actor),
      { row } = await entity(c, a, id, true);
    checkVersion(row.lock_version, data.version);
    const revision = (
      await c.query("SELECT document,created_by FROM vehicle_revisions WHERE id=$1", [
        row.current_revision_id,
      ])
    ).rows[0];
    if (data.decision === "publish") {
      if (revision.created_by === a.id)
        throw new CmsError(403, "INDEPENDENT_REVIEW", "Otra persona debe verificar esta revisión.");
      await validateDocument(c, row.kind, vehicleDocumentSchema.parse(revision.document), true);
      if (row.parent_id && !(await publishedVehicle(c, row.parent_id)))
        throw new CmsError(
          409,
          "VEHICLE_PARENT",
          "Publica y verifica primero los padres de esta ficha.",
        );
      await c.query(
        "UPDATE vehicle_records SET published_revision_id=current_revision_id,lock_version=lock_version+1,updated_at=now() WHERE entity_id=$1",
        [id],
      );
    } else
      await c.query(
        "UPDATE vehicle_records SET published_revision_id=CASE WHEN $2='withdraw' THEN NULL ELSE published_revision_id END,lock_version=lock_version+1,updated_at=now() WHERE entity_id=$1",
        [id, data.decision],
      );
    const reviewedRevision =
      data.decision === "withdraw"
        ? (row.published_revision_id ?? row.current_revision_id)
        : row.current_revision_id;
    await c.query(
      "INSERT INTO vehicle_reviews(entity_id,revision_id,actor_id,decision,reason) VALUES($1,$2,$3,$4,$5)",
      [id, reviewedRevision, a.id, data.decision, data.reason],
    );
    await recordCmsAudit(c, a, null, null, `vehicle_${data.decision}`, {
      vehicleId: id,
      revisionId: reviewedRevision,
      reason: data.reason,
    });
  });
}
