import { vehicleEligible } from "../seo/head.ts";
import type { Pool, PoolClient } from "pg";
import { CmsError, getCmsPool, transaction } from "../cms/database.server.ts";
import { publishedVehicle, publishedVehicleLinks, publishedVehicles } from "./visibility.server.ts";
import { publicArticlesForVehicles } from "../magazine/public.server.ts";
export async function publicVehicleCatalog(database?: Pool) {
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const page = await vehicleSeoPage(c, 0, 100);
      return {
        status: "ready" as const,
        vehicles: page.all.map((v) => ({
          id: v.id,
          kind: v.kind,
          slug: v.slug,
          name: v.name,
          ...(v.path ? { path: v.path } : {}),
        })),
        hasIndexableContent: page.indexable.length > 0,
      };
    });
  } catch (error) {
    return {
      status:
        error instanceof CmsError && error.code === "NOT_CONFIGURED"
          ? ("unconfigured" as const)
          : ("unavailable" as const),
      vehicles: [],
    };
  }
}
export async function publicVehicleById(id: string, database?: Pool) {
  try {
    const db = database ?? getCmsPool();
    return await transaction(db, async (c) => {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const vehicle = await publishedVehicle(c, id);
      if (!vehicle) return { status: "not_found" as const };
      const childrenIds = (
        await c.query(
          "SELECT id FROM vehicle_entities WHERE parent_id=$1 ORDER BY slug LIMIT 100",
          [id],
        )
      ).rows.map((r) => r.id);
      const children = await publishedVehicleLinks(c, childrenIds);
      const descendantIds = (
        await c.query(
          "WITH RECURSIVE descendants AS (SELECT id FROM vehicle_entities WHERE id=$1 UNION ALL SELECT e.id FROM vehicle_entities e JOIN descendants d ON e.parent_id=d.id) SELECT id FROM descendants",
          [id],
        )
      ).rows.map((r) => r.id);
      const visibleIds = (await publishedVehicleLinks(c, descendantIds)).map((v) => v.id);
      const news = await publicArticlesForVehicles(c, visibleIds);
      const media = (
        await c.query(
          'SELECT id,url,alt,license,attribution,mime_type AS "mimeType",width,height,responsive_variants AS "responsiveVariants" FROM cms_media WHERE id=ANY($1::uuid[]) AND mime_type LIKE \'image/%\' AND length(trim(license))>0',
          [vehicle.document.gallery.map((g) => g.mediaId)],
        )
      ).rows as {
        id: string;
        url: string;
        alt: string;
        license: string;
        attribution: string;
        mimeType: string;
        width: number | null;
        height: number | null;
        responsiveVariants: import("../seo/media.ts").ImageVariant[];
      }[];
      return { status: "found" as const, vehicle, children, news, media };
    });
  } catch {
    return { status: "unavailable" as const };
  }
}

export async function vehicleSeoPage(c: PoolClient, offset: number, limit: number) {
  const ids = (
    await c.query(
      "SELECT e.id FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id WHERE r.published_revision_id IS NOT NULL ORDER BY e.id LIMIT $1 OFFSET $2",
      [limit, offset],
    )
  ).rows.map((r) => r.id);
  const all = await publishedVehicles(c, ids);
  const children = (
    await c.query(
      "SELECT e.id,e.parent_id FROM vehicle_entities e JOIN vehicle_records r ON r.entity_id=e.id WHERE e.parent_id=ANY($1::uuid[]) AND r.published_revision_id IS NOT NULL",
      [ids],
    )
  ).rows;
  const visibleChildren = new Set(
    (
      await publishedVehicleLinks(
        c,
        children.map((r) => r.id),
      )
    ).map((v) => v.id),
  );
  const counts = new Map<string, number>();
  for (const child of children)
    if (visibleChildren.has(child.id))
      counts.set(child.parent_id, (counts.get(child.parent_id) ?? 0) + 1);
  return { all, indexable: all.filter((v) => vehicleEligible(v, counts.get(v.id) ?? 0)) };
}
