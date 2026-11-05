import type { Pool, PoolClient } from "pg";
import {
  sourceSchema,
  vehicleDocumentSchema,
  documentEvidence,
  vehiclePath,
  type VehicleDocument,
  type VehicleKind,
} from "./model.ts";
type Database = Pool | PoolClient;
export interface VehicleLink {
  id: string;
  name: string;
  kind: VehicleKind;
  slug: string;
  path?: string;
}
export interface PublishedVehicle extends VehicleLink {
  path: string;
  document: VehicleDocument;
  revisionId: string;
  updatedAt: string;
  parents: VehicleLink[];
  sources: { revisionId: string; title: string; url: string; license: string }[];
}
export function sourceAvailable(input: unknown, now = new Date()) {
  const parsed = sourceSchema.safeParse(input);
  return (
    parsed.success &&
    parsed.data.authorized &&
    !!parsed.data.checkedAt &&
    (!parsed.data.expiresAt || Date.parse(parsed.data.expiresAt) > now.getTime())
  );
}
interface Row {
  id: string;
  kind: VehicleKind;
  slug: string;
  parent_id: string | null;
  revision_id: string | null;
  document: unknown;
  created_at: Date;
}
// Resolve a set and all its ancestors in two queries, rather than one query per card.
export async function publishedVehicles(c: Database, ids: string[]): Promise<PublishedVehicle[]> {
  if (!ids.length) return [];
  const rows = (
    await c.query<Row>(
      `WITH RECURSIVE ancestry AS (
   SELECT id,parent_id FROM vehicle_entities WHERE id=ANY($1::uuid[])
   UNION SELECT e.id,e.parent_id FROM vehicle_entities e JOIN ancestry a ON a.parent_id=e.id
 ) SELECT e.id,e.kind,e.slug,e.parent_id,r.published_revision_id AS revision_id,v.document,v.created_at
 FROM ancestry a JOIN vehicle_entities e ON e.id=a.id JOIN vehicle_records r ON r.entity_id=e.id
 LEFT JOIN vehicle_revisions v ON v.id=r.published_revision_id`,
      [ids],
    )
  ).rows;
  const records = new Map(rows.map((r) => [r.id, r]));
  const docs = new Map<string, VehicleDocument>();
  for (const row of rows) {
    const parsed = vehicleDocumentSchema.safeParse(row.document);
    if (row.revision_id && parsed.success) docs.set(row.id, parsed.data);
  }
  const refs = [
    ...new Set(
      [...docs.values()].flatMap((d) => documentEvidence(d).map((e) => e.sourceRevisionId)),
    ),
  ];
  const sources = (
    await c.query<{ id: string; data: unknown }>(
      "SELECT r.id,r.data FROM vehicle_source_revisions r JOIN vehicle_sources s ON s.current_revision_id=r.id WHERE r.id=ANY($1::uuid[])",
      [refs],
    )
  ).rows;
  const available = new Map(
    sources.filter((s) => sourceAvailable(s.data)).map((s) => [s.id, sourceSchema.parse(s.data)]),
  );
  const result: PublishedVehicle[] = [];
  for (const id of [...new Set(ids)]) {
    const chain: Row[] = [];
    let row = records.get(id);
    while (row && chain.length < 4) {
      chain.push(row);
      row = row.parent_id ? records.get(row.parent_id) : undefined;
    }
    if (!chain.length || chain.at(-1)!.parent_id !== null || chain.some((r) => !docs.has(r.id)))
      continue;
    const chainRefs = [
      ...new Set(
        chain.flatMap((r) => documentEvidence(docs.get(r.id)!).map((e) => e.sourceRevisionId)),
      ),
    ];
    if (chainRefs.some((ref) => !available.has(ref))) continue;
    const first = chain[0]!,
      doc = docs.get(id)!;
    result.push({
      id,
      kind: first.kind,
      slug: first.slug,
      path: vehiclePath([...chain].reverse(), id),
      name: doc.name,
      document: doc,
      revisionId: first.revision_id!,
      updatedAt: first.created_at.toISOString(),
      parents: chain
        .slice(1)
        .map((p) => ({
          id: p.id,
          kind: p.kind,
          slug: p.slug,
          name: docs.get(p.id)!.name,
          path: vehiclePath(chain.slice(chain.indexOf(p)).reverse(), p.id),
        }))
        .reverse(),
      sources: chainRefs.map((ref) => {
        const d = available.get(ref)!;
        return { revisionId: ref, title: d.title, url: d.url, license: d.license };
      }),
    });
  }
  return result;
}
export async function publishedVehicle(c: Database, id: string): Promise<PublishedVehicle | null> {
  return (await publishedVehicles(c, [id]))[0] ?? null;
}
export async function publishedVehicleLinks(c: Database, ids: string[]): Promise<VehicleLink[]> {
  return (await publishedVehicles(c, ids)).map((v) => ({
    id: v.id,
    kind: v.kind,
    slug: v.slug,
    name: v.name,
    ...(v.path ? { path: v.path } : {}),
  }));
}
