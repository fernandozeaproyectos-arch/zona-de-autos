import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { CmsError, transaction } from "../cms/database.server.ts";
import { requireActiveActor, recordCmsAudit } from "../cms/service.server.ts";
import { isReviewer, type Actor } from "../cms/model.ts";
import {
  termSchema,
  guideSchema,
  importSchema,
  analysisSchema,
  categories,
  reviewStates,
  type Term,
  type Guide,
  type GlossaryRecord,
  type RecordDetail,
  type ActiveTerm,
} from "./model.ts";
import { analyzeGlossary } from "./advice.ts";
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
export const searchKey = (v: string) =>
  v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const termKey = (v: Term) =>
  [
    v.lemma.normalize("NFC").toLocaleLowerCase("es").replace(/\s+/g, " "),
    v.category,
    v.region,
  ].join("|");
const searchText = (v: Term) =>
  searchKey([v.lemma, v.definition, ...v.synonyms.map((s) => s.term)].join(" "));
async function reviewer(c: PoolClient, actor: Actor) {
  const a = await requireActiveActor(c, actor);
  if (!isReviewer(a.role))
    throw new CmsError(
      403,
      "FORBIDDEN",
      "Solo el equipo revisor administra el glosario y la guía.",
    );
  return a;
}
async function lock(c: PoolClient) {
  await c.query("SELECT pg_advisory_xact_lock(731903832)");
}
const select =
  "SELECT r.*,v.data,v.revision_number,(SELECT max(reviewed_at) FROM editorial_glossary_reviews w WHERE w.record_id=r.id AND w.decision IN ('approve','reject')) AS reviewed_at FROM editorial_glossary_records r JOIN editorial_glossary_revisions v ON v.id=r.current_revision_id";
export async function glossaryCatalog(db: Pool, actor: Actor, input: unknown) {
  const filter = z
    .object({
      q: z.string().trim().max(160).default(""),
      category: z.enum(categories).optional(),
      state: z.enum(reviewStates).optional(),
      page: z.number().int().min(1).max(10000).default(1),
    })
    .strict()
    .parse(input);
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    const where =
        "r.kind='term' AND ($1='' OR strpos(r.search_text,$1)>0) AND ($2::text IS NULL OR r.category=$2) AND ($3::text IS NULL OR r.state=$3)",
      params = [searchKey(filter.q), filter.category ?? null, filter.state ?? null];
    const total = Number(
      (
        await c.query(
          `SELECT count(*) AS n FROM editorial_glossary_records r WHERE ${where}`,
          params,
        )
      ).rows[0].n,
    );
    const records = (
      await c.query<GlossaryRecord>(
        `${select} WHERE ${where} ORDER BY r.record_key,r.id LIMIT 50 OFFSET $4`,
        [...params, (filter.page - 1) * 50],
      )
    ).rows;
    return { records, total, page: filter.page, pageSize: 50 };
  });
}
async function detail(c: PoolClient, id: string): Promise<RecordDetail> {
  const record = (await c.query<GlossaryRecord>(`${select} WHERE r.id=$1`, [id])).rows[0];
  if (!record) throw new CmsError(404, "NOT_FOUND", "Entrada del glosario no encontrada.");
  return {
    record,
    revisions: (
      await c.query(
        "SELECT id,revision_number,data,change_note,created_at,import_id FROM editorial_glossary_revisions WHERE record_id=$1 ORDER BY revision_number DESC LIMIT 100",
        [id],
      )
    ).rows,
    reviews: (
      await c.query(
        "SELECT w.id::text,w.decision,w.reason,w.reviewed_at,w.revision_id,u.display_name AS actor_name FROM editorial_glossary_reviews w LEFT JOIN cms_users u ON u.id=w.actor_id WHERE w.record_id=$1 ORDER BY w.id DESC LIMIT 100",
        [id],
      )
    ).rows,
  };
}
export async function glossaryDetail(db: Pool, actor: Actor, id: string) {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    return detail(c, id);
  });
}
export async function styleGuide(db: Pool, actor: Actor) {
  return transaction(db, async (c) => {
    await reviewer(c, actor);
    const row = (
      await c.query(
        "SELECT id,approved_revision_id FROM editorial_glossary_records WHERE kind='guide' AND record_key='main'",
      )
    ).rows[0];
    const d = await detail(c, row.id);
    return {
      ...d,
      active: (
        await c.query(
          "SELECT data,id,revision_number FROM editorial_glossary_revisions WHERE id=$1",
          [row.approved_revision_id],
        )
      ).rows[0],
    };
  });
}
async function insertTerm(
  c: PoolClient,
  actor: Actor,
  data: Term,
  note: string,
  importId: string | null,
) {
  if (
    Number(
      (await c.query("SELECT count(*) AS n FROM editorial_glossary_records WHERE kind='term'"))
        .rows[0].n,
    ) >= 5000
  )
    throw new CmsError(
      400,
      "LIMIT",
      "Máximo 5000 términos; no se elimina el histórico para ocultar el límite.",
    );
  const id = (
    await c.query(
      "INSERT INTO editorial_glossary_records(kind,record_key,search_text,category,region,state,created_by) VALUES('term',$1,$2,$3,$4,$5,$6) RETURNING id",
      [
        termKey(data),
        searchText(data),
        data.category,
        data.region,
        importId ? "pending_review" : "draft",
        actor.id,
      ],
    )
  ).rows[0].id;
  const revision = (
    await c.query(
      "INSERT INTO editorial_glossary_revisions(record_id,revision_number,data,change_note,import_id,created_by) VALUES($1,1,$2,$3,$4,$5) RETURNING id",
      [id, JSON.stringify(data), note, importId, actor.id],
    )
  ).rows[0].id;
  await c.query("UPDATE editorial_glossary_records SET current_revision_id=$2 WHERE id=$1", [
    id,
    revision,
  ]);
  if (importId)
    await c.query(
      "INSERT INTO editorial_glossary_reviews(record_id,revision_id,decision,reason,actor_id) VALUES($1,$2,'submit','Importación pendiente de revisión individual',$3)",
      [id, revision, actor.id],
    );
  await recordCmsAudit(c, actor, null, null, "glossary_created", {
    recordId: id,
    revisionId: revision,
    importId,
  });
  return { id };
}
export async function saveGlossaryRecord(db: Pool, actor: Actor, input: unknown) {
  const body = z
    .object({
      kind: z.enum(["term", "guide"]),
      id: z.string().uuid().nullable(),
      version: z.number().int().positive().nullable(),
      data: z.unknown(),
      note: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  const data = body.kind === "term" ? termSchema.parse(body.data) : guideSchema.parse(body.data);
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const key = body.kind === "term" ? termKey(data as Term) : "main";
    if (
      (
        await c.query(
          "SELECT id FROM editorial_glossary_records WHERE kind=$1 AND record_key=$2 AND ($3::uuid IS NULL OR id<>$3)",
          [body.kind, key, body.id],
        )
      ).rowCount
    )
      throw new CmsError(
        409,
        "DUPLICATE_TERM",
        "Ya existe ese lema/categoría/región o guía; edita su revisión.",
      );
    if (!body.id) {
      if (body.kind !== "term")
        throw new CmsError(400, "VALIDATION", "Edita la guía editorial existente.");
      return insertTerm(c, current, data as Term, body.note, null);
    }
    const old = (
      await c.query<GlossaryRecord>(`${select} WHERE r.id=$1 FOR UPDATE OF r`, [body.id])
    ).rows[0];
    if (!old || old.kind !== body.kind || old.lock_version !== body.version)
      throw new CmsError(409, "CONFLICT", "La entrada cambió; recarga antes de guardar.");
    const revision = (
      await c.query(
        "INSERT INTO editorial_glossary_revisions(record_id,revision_number,data,change_note,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [old.id, old.revision_number + 1, JSON.stringify(data), body.note, current.id],
      )
    ).rows[0].id;
    await c.query(
      "UPDATE editorial_glossary_records SET record_key=$2,search_text=$3,category=$4,region=$5,current_revision_id=$6,state='draft',lock_version=lock_version+1 WHERE id=$1",
      [
        old.id,
        key,
        body.kind === "term" ? searchText(data as Term) : "",
        body.kind === "term" ? (data as Term).category : "style",
        data.region,
        revision,
      ],
    );
    await recordCmsAudit(c, current, null, null, "glossary_revision_saved", {
      recordId: old.id,
      revisionId: revision,
      previousRevision: old.current_revision_id,
      note: body.note,
    });
    return { id: old.id };
  });
}
export async function reviewGlossaryRecord(db: Pool, actor: Actor, id: string, input: unknown) {
  const body = z
    .object({
      version: z.number().int().positive(),
      revisionId: z.string().uuid(),
      decision: z.enum(["submit", "approve", "reject", "archive"]),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(input);
  await transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    await lock(c);
    const row = (await c.query<GlossaryRecord>(`${select} WHERE r.id=$1 FOR UPDATE OF r`, [id]))
      .rows[0];
    if (!row || row.lock_version !== body.version || row.current_revision_id !== body.revisionId)
      throw new CmsError(409, "CONFLICT", "La revisión cambió; recarga.");
    if (body.decision === "submit" && row.state !== "draft")
      throw new CmsError(400, "STATE", "Solo un borrador puede enviarse a revisión.");
    if (["approve", "reject"].includes(body.decision) && row.state !== "pending_review")
      throw new CmsError(400, "STATE", "La revisión debe estar pendiente antes de decidir.");
    if (body.decision === "archive" && row.kind === "guide")
      throw new CmsError(
        400,
        "STATE",
        "La guía base debe conservar una versión activa; aprueba una sustitución.",
      );
    if (body.decision === "approve" && row.kind === "term") {
      const term = termSchema.parse(row.data);
      if (
        ["connectors", "mexican", "attribution"].includes(term.category) &&
        term.synonyms.some((s) => s.meaning !== term.meaning)
      )
        throw new CmsError(
          400,
          "SEMANTIC_MISMATCH",
          "Una alternativa cambia la función semántica: corrige la revisión antes de aprobar.",
        );
    }
    await c.query(
      "INSERT INTO editorial_glossary_reviews(record_id,revision_id,decision,reason,actor_id) VALUES($1,$2,$3,$4,$5)",
      [id, body.revisionId, body.decision, body.reason, current.id],
    );
    const state =
      body.decision === "submit"
        ? "pending_review"
        : body.decision === "approve"
          ? "approved"
          : body.decision === "archive"
            ? "archived"
            : "draft";
    await c.query(
      "UPDATE editorial_glossary_records SET state=$2,approved_revision_id=CASE WHEN $3='approve' THEN current_revision_id WHEN $3='archive' THEN NULL ELSE approved_revision_id END,lock_version=lock_version+1 WHERE id=$1",
      [id, state, body.decision],
    );
    await recordCmsAudit(c, current, null, null, "glossary_reviewed", {
      recordId: id,
      revisionId: body.revisionId,
      decision: body.decision,
      reason: body.reason,
      previousActive: row.approved_revision_id,
    });
  });
}
export async function importDictionary(db: Pool, actor: Actor, input: unknown) {
  const body = z
    .object({ preview: z.boolean(), rightsConfirmed: z.boolean(), payload: importSchema })
    .strict()
    .parse(input);
  if (new TextEncoder().encode(JSON.stringify(body.payload)).length > 500000)
    throw new CmsError(400, "LIMIT", "Diccionario de máximo 500 KB.");
  const keys = body.payload.terms.map(termKey);
  if (new Set(keys).size !== keys.length)
    throw new CmsError(
      400,
      "DUPLICATE_TERM",
      "Hay lemas repetidos en el archivo para la misma categoría y región.",
    );
  return transaction(db, async (c) => {
    const current = await reviewer(c, actor);
    if (!body.preview) await lock(c);
    const existing = new Set(
      (
        await c.query(
          "SELECT record_key FROM editorial_glossary_records WHERE kind='term' AND record_key=ANY($1::text[])",
          [keys],
        )
      ).rows.map((r) => r.record_key),
    );
    const rows = body.payload.terms.map((t) => ({
      lemma: t.lemma,
      category: t.category,
      region: t.region,
      duplicate: existing.has(termKey(t)),
    }));
    let importId: string | null = null;
    if (!body.preview) {
      if (!body.rightsConfirmed)
        throw new CmsError(
          400,
          "RIGHTS_REQUIRED",
          "Confirma derechos y procedencia antes de importar; todos los términos requerirán revisión.",
        );
      importId = (
        await c.query(
          "INSERT INTO editorial_dictionary_imports(provenance,checksum,row_count,created_by) VALUES($1,$2,$3,$4) RETURNING id",
          [JSON.stringify(body.payload.source), hash(body.payload), rows.length, current.id],
        )
      ).rows[0].id;
      for (const term of body.payload.terms)
        if (!existing.has(termKey(term)))
          await insertTerm(
            c,
            current,
            term,
            "Importación con revisión individual obligatoria",
            importId,
          );
      await recordCmsAudit(c, current, null, null, "dictionary_imported", {
        importId,
        checksum: hash(body.payload),
        source: body.payload.source,
        created: rows.filter((r) => !r.duplicate).length,
        duplicates: existing.size,
      });
    }
    return {
      rows,
      importId,
      created: body.preview ? 0 : rows.filter((r) => !r.duplicate).length,
      duplicates: rows.filter((r) => r.duplicate).length,
      pending: rows.filter((r) => !r.duplicate).length,
    };
  });
}
export async function glossaryAdvice(db: Pool, actor: Actor, input: unknown) {
  const data = analysisSchema.parse(input);
  return transaction(db, async (c) => {
    const current = await requireActiveActor(c, actor);
    const rows = (
      await c.query(
        "SELECT r.id,v.id AS revision_id,v.data FROM editorial_glossary_records r JOIN editorial_glossary_revisions v ON v.id=r.approved_revision_id WHERE r.kind='term' AND r.state<>'archived' ORDER BY r.record_key,r.id LIMIT 1001",
      )
    ).rows;
    const guide = (
      await c.query(
        "SELECT approved_revision_id FROM editorial_glossary_records WHERE kind='guide' AND record_key='main'",
      )
    ).rows[0];
    const entries: ActiveTerm[] = rows
      .slice(0, 1000)
      .map((r) => ({ id: r.id, revisionId: r.revision_id, data: termSchema.parse(r.data) }));
    const result = analyzeGlossary(data, entries, guide?.approved_revision_id ?? null);
    if (rows.length > 1000) {
      result.truncated = true;
      result.suggestions = [];
      result.notice =
        "Más de 1000 términos activos: revisión parcial; no se habilitan sugerencias con cobertura incompleta.";
    }
    await recordCmsAudit(c, current, null, null, "glossary_consulted", {
      textHash: hash(data.text),
      guideRevisionId: result.guideRevisionId,
      termRevisions: result.termsRevisionIds,
      origin: data.origin,
      context: data.context,
      suggestions: result.suggestions.length,
      issues: result.issues.length,
      truncated: result.truncated,
    });
    return result;
  });
}
