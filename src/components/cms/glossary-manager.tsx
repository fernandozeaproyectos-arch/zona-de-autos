import { useCallback, useEffect, useState, type FormEvent } from "react";
import { cmsApi } from "./cms-api";
import {
  categories,
  categoryLabels,
  contexts,
  roles,
  reviewStates,
  type Term,
  type Guide,
  type RecordDetail,
  type GlossaryRecord,
  type GlossaryAnalysis,
} from "../../features/glossary/model";
const stateLabels = {
  draft: "Borrador",
  pending_review: "Pendiente de revisión",
  approved: "Aprobada",
  archived: "Archivada",
};
const contextLabels: Record<(typeof contexts)[number], string> = {
  general: "General",
  comparison: "Comparación",
  specification: "Especificaciones",
  performance: "Prestaciones",
  pricing: "Precios",
  charging: "Carga",
  attribution: "Atribución",
  chronology: "Cronología",
  contrast: "Contraste",
  cause: "Causa",
  safety: "Seguridad",
  accident: "Accidentes",
  litigation: "Litigios",
  recall: "Retiros",
  quote: "Cita literal",
};
const roleLabels: Record<(typeof roles)[number], string> = {
  addition: "Adición",
  contrast: "Contraste",
  cause: "Causa",
  consequence: "Consecuencia",
  condition: "Condición",
  sequence: "Secuencia",
  attribution_neutral: "Atribución neutral",
  certainty: "Certeza",
  uncertainty: "Incertidumbre",
  vehicle_generic: "Vehículo genérico",
  other: "Solo consulta / no determinada",
};
const date = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-CO", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Bogota",
      }).format(new Date(value))
    : "Sin revisión registrada";
const lines = (s: string) =>
  s
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
const initial: Term = {
  lemma: "",
  definition: "",
  category: "connectors",
  meaning: "contrast",
  synonyms: [],
  examples: [],
  forbiddenContexts: [],
  technicalLevel: "basic",
  region: "MX",
  protected: false,
};
function TermForm({
  record,
  busy,
  onSave,
}: {
  record: GlossaryRecord | null;
  busy: boolean;
  onSave: (data: Term, note: string) => Promise<void>;
}) {
  const [value, setValue] = useState<Term>((record?.data as Term) ?? initial),
    [examples, setExamples] = useState((value.examples ?? []).join("\n")),
    [forbidden, setForbidden] = useState(value.forbiddenContexts.join("\n")),
    [note, setNote] = useState("");
  const patch = (p: Partial<Term>) => setValue((v) => ({ ...v, ...p }));
  return (
    <form
      className="cms-panel"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(
          { ...value, examples: lines(examples), forbiddenContexts: lines(forbidden) },
          note,
        );
      }}
    >
      <h3>{record ? "Editar revisión del término" : "Nuevo término"}</h3>
      <fieldset disabled={busy}>
        <legend>Definición y contexto</legend>
        <label>
          Lema
          <input
            required
            maxLength={100}
            value={value.lemma}
            onChange={(e) => patch({ lemma: e.target.value })}
          />
        </label>
        <label>
          Definición
          <textarea
            aria-label="Definición"
            required
            maxLength={1500}
            value={value.definition}
            onChange={(e) => patch({ definition: e.target.value })}
          />
        </label>
        <div className="cms-grid">
          <label>
            Categoría
            <select
              aria-label="Categoría del término"
              value={value.category}
              onChange={(e) => patch({ category: e.target.value as Term["category"] })}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabels[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Función semántica
            <select
              aria-label="Función semántica del término"
              value={value.meaning}
              onChange={(e) => patch({ meaning: e.target.value as Term["meaning"] })}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nivel técnico
            <select
              aria-label="Nivel técnico"
              value={value.technicalLevel}
              onChange={(e) => patch({ technicalLevel: e.target.value as Term["technicalLevel"] })}
            >
              <option value="basic">Básico</option>
              <option value="intermediate">Intermedio</option>
              <option value="advanced">Avanzado</option>
            </select>
          </label>
          <label>
            Región
            <select
              aria-label="Región del término"
              value={value.region}
              onChange={(e) => patch({ region: e.target.value as Term["region"] })}
            >
              {["MX", "neutral", "ES", "AR", "CO"].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="cms-check">
          <input
            type="checkbox"
            checked={value.protected}
            onChange={(e) => patch({ protected: e.target.checked })}
          />
          Solo consulta: no sugerir sustituciones
        </label>
        <p>
          Categorías técnicas y narrativas siempre son de consulta, aunque esta casilla esté
          desmarcada.
        </p>
        <label>
          Ejemplos válidos (uno por línea)
          <textarea
            aria-label="Ejemplos válidos (uno por línea)"
            required
            value={examples}
            onChange={(e) => setExamples(e.target.value)}
          />
        </label>
        <label>
          Contextos prohibidos (frases, una por línea)
          <textarea
            aria-label="Contextos prohibidos (frases, una por línea)"
            value={forbidden}
            onChange={(e) => setForbidden(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>Sinónimos contextuales</legend>
          {value.synonyms.map((s, i) => {
            const update = (p: Partial<typeof s>) =>
              patch({ synonyms: value.synonyms.map((x, n) => (n === i ? { ...x, ...p } : x)) });
            return (
              <div className="cms-panel" key={i}>
                <label>
                  Alternativa {i + 1}
                  <input
                    maxLength={100}
                    required
                    value={s.term}
                    onChange={(e) => update({ term: e.target.value })}
                  />
                </label>
                <label>
                  Función de alternativa {i + 1}
                  <select
                    aria-label={`Función de alternativa ${i + 1}`}
                    value={s.meaning}
                    onChange={(e) => update({ meaning: e.target.value as typeof s.meaning })}
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {roleLabels[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Contextos permitidos {i + 1}
                  <select
                    aria-label={`Contextos permitidos ${i + 1}`}
                    multiple
                    size={5}
                    value={s.contexts}
                    onChange={(e) =>
                      update({
                        contexts: [...e.target.selectedOptions].map(
                          (o) => o.value as (typeof contexts)[number],
                        ),
                      })
                    }
                  >
                    {contexts.map((c) => (
                      <option key={c} value={c}>
                        {contextLabels[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Contextos excluidos {i + 1}
                  <select
                    aria-label={`Contextos excluidos ${i + 1}`}
                    multiple
                    size={4}
                    value={s.forbiddenContexts}
                    onChange={(e) =>
                      update({
                        forbiddenContexts: [...e.target.selectedOptions].map(
                          (o) => o.value as (typeof contexts)[number],
                        ),
                      })
                    }
                  >
                    {contexts.map((c) => (
                      <option key={c} value={c}>
                        {contextLabels[c]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Justificación de alternativa {i + 1}
                  <input
                    maxLength={400}
                    required
                    value={s.explanation}
                    onChange={(e) => update({ explanation: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => patch({ synonyms: value.synonyms.filter((_, n) => n !== i) })}
                >
                  Quitar alternativa {i + 1}
                </button>
              </div>
            );
          })}
          <button
            type="button"
            disabled={value.synonyms.length >= 12}
            onClick={() =>
              patch({
                synonyms: [
                  ...value.synonyms,
                  {
                    term: "",
                    meaning: value.meaning,
                    contexts: ["general"],
                    forbiddenContexts: [],
                    explanation: "",
                  },
                ],
              })
            }
          >
            Añadir alternativa
          </button>
        </fieldset>
        <label>
          Motivo del cambio
          <input
            required
            minLength={5}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button>Guardar borrador del término</button>
      </fieldset>
    </form>
  );
}
function GuideForm({
  record,
  busy,
  onSave,
}: {
  record: GlossaryRecord;
  busy: boolean;
  onSave: (data: Guide, note: string) => Promise<void>;
}) {
  const [value, setValue] = useState<Guide>(record.data as Guide),
    [note, setNote] = useState("");
  return (
    <form
      className="cms-panel"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(value, note);
      }}
    >
      <h3>Editar guía de estilo</h3>
      <fieldset disabled={busy}>
        <legend>Nueva revisión de la guía</legend>
        <label>
          Título de la guía
          <input
            maxLength={160}
            required
            value={value.title}
            onChange={(e) => setValue({ ...value, title: e.target.value })}
          />
        </label>
        {value.sections.map((s, i) => (
          <div key={i}>
            <label>
              Sección {i + 1}
              <input
                required
                maxLength={120}
                value={s.heading}
                onChange={(e) =>
                  setValue({
                    ...value,
                    sections: value.sections.map((x, n) =>
                      n === i ? { ...x, heading: e.target.value } : x,
                    ),
                  })
                }
              />
            </label>
            <label>
              Reglas de sección {i + 1} (una por línea)
              <textarea
                aria-label={`Reglas de sección ${i + 1} (una por línea)`}
                value={s.rules.join("\n")}
                onChange={(e) =>
                  setValue({
                    ...value,
                    sections: value.sections.map((x, n) =>
                      n === i ? { ...x, rules: e.target.value.split("\n") } : x,
                    ),
                  })
                }
              />
            </label>
          </div>
        ))}
        <button
          type="button"
          disabled={value.sections.length >= 15}
          onClick={() =>
            setValue({ ...value, sections: [...value.sections, { heading: "", rules: [""] }] })
          }
        >
          Añadir sección
        </button>
        <label>
          Motivo del cambio
          <input
            required
            minLength={5}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button>Guardar borrador de guía</button>
      </fieldset>
    </form>
  );
}
function Reviews({
  detail,
  busy,
  onReview,
}: {
  detail: RecordDetail;
  busy: boolean;
  onReview: (
    decision: "submit" | "approve" | "reject" | "archive",
    reason: string,
  ) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const r = detail.record;
  return (
    <>
      <fieldset disabled={busy}>
        <legend>Revisión editorial</legend>
        <p>
          Revisión {r.revision_number} · {stateLabels[r.state]}.{" "}
          {r.approved_revision_id && r.current_revision_id !== r.approved_revision_id
            ? "La revisión aprobada anterior sigue activa."
            : ""}
        </p>
        <label>
          Motivo de la decisión
          <input
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {r.state === "draft" && (
          <button
            disabled={reason.trim().length < 5}
            onClick={() => void onReview("submit", reason)}
          >
            Enviar a revisión
          </button>
        )}
        {r.state === "pending_review" && (
          <>
            <button
              disabled={reason.trim().length < 5}
              onClick={() => void onReview("approve", reason)}
            >
              Aprobar revisión
            </button>
            <button
              disabled={reason.trim().length < 5}
              onClick={() => void onReview("reject", reason)}
            >
              Rechazar revisión
            </button>
          </>
        )}
        {r.kind === "term" && r.state !== "archived" && (
          <button
            disabled={reason.trim().length < 5}
            onClick={() => void onReview("archive", reason)}
          >
            Retirar término activo
          </button>
        )}
      </fieldset>
      <details>
        <summary>Historial de versiones y decisiones</summary>
        <ul>
          {detail.reviews.map((w) => (
            <li key={w.id}>
              {date(w.reviewed_at)} · {w.actor_name ?? "Sistema: guía original del producto"} ·{" "}
              {w.decision} · {w.reason}
            </li>
          ))}
        </ul>
        <ul>
          {detail.revisions.map((v) => (
            <li key={v.id}>
              <strong>Versión {v.revision_number}</strong> · {date(v.created_at)} · {v.change_note}{" "}
              {v.import_id ? "· Importación documentada" : ""}
              <details>
                <summary>Contenido de versión {v.revision_number}</summary>
                <pre className="event-evidence">{JSON.stringify(v.data, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ul>
        <p>Últimas 100 versiones y decisiones de esta vista; sin eliminación del histórico.</p>
      </details>
    </>
  );
}
function DictionaryImport({
  busy,
  onRun,
}: {
  busy: boolean;
  onRun: (body: unknown) => Promise<unknown>;
}) {
  const [text, setText] = useState(""),
    [rights, setRights] = useState(false),
    [preview, setPreview] = useState<{
      rows: { lemma: string; duplicate: boolean }[];
      created: number;
      duplicates: number;
      pending: number;
    } | null>(null),
    [error, setError] = useState("");
  const run = async (commit: boolean) => {
    setError("");
    try {
      const payload = JSON.parse(text);
      setPreview(
        (await onRun({ preview: !commit, rightsConfirmed: rights, payload })) as NonNullable<
          typeof preview
        >,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "JSON no válido.");
    }
  };
  return (
    <details>
      <summary>Importar diccionario con revisión</summary>
      <fieldset disabled={busy}>
        <legend>JSON, máximo 100 términos y 500 KB</legend>
        <p>
          Requiere procedencia y derechos. Cada término nuevo queda pendiente de revisión
          individual; no se sobrescriben entradas existentes. Plantilla en
          docs/examples/glossary-original.json.
        </p>
        {error && <p role="alert">{error}</p>}
        <label>
          Archivo JSON
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                if (f.size > 500000) {
                  setError("Máximo 500 KB.");
                  return;
                }
                setText(await f.text());
                setPreview(null);
              }
            }}
          />
        </label>
        <label>
          Contenido del diccionario
          <textarea
            aria-label="Contenido del diccionario"
            maxLength={500000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPreview(null);
            }}
          />
        </label>
        <label className="cms-check">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
          He comprobado los derechos de importación y la procedencia declarada
        </label>
        <button onClick={() => void run(false)}>Validar diccionario</button>
        <button disabled={!preview || !rights} onClick={() => void run(true)}>
          Importar como pendientes
        </button>
        {preview && (
          <>
            <p>
              {preview.rows.length} términos válidos · {preview.duplicates} duplicados ·{" "}
              {preview.created} creados · {preview.pending} requieren revisión.
            </p>
            <ul>
              {preview.rows.map((r, i) => (
                <li key={i}>
                  {r.lemma} ·{" "}
                  {r.duplicate ? "Existente, no se sobrescribe" : "Nuevo, pendiente de revisión"}
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>
    </details>
  );
}
function AdviceForm() {
  const [text, setText] = useState(""),
    [context, setContext] = useState<(typeof contexts)[number]>("general"),
    [region, setRegion] = useState<"MX" | "neutral">("MX"),
    [origin, setOrigin] = useState<"own_draft" | "third_party" | "unknown">("unknown"),
    [protectedText, setProtectedText] = useState(""),
    [result, setResult] = useState<GlossaryAnalysis | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const run = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const protectedRanges = lines(protectedText).flatMap((phrase) => {
        const ranges: { start: number; end: number; kind: "fact" }[] = [];
        let p = text.indexOf(phrase);
        while (p !== -1) {
          ranges.push({ start: p, end: p + phrase.length, kind: "fact" });
          p = text.indexOf(phrase, p + phrase.length);
        }
        return ranges;
      });
      setResult(
        await cmsApi<GlossaryAnalysis>("/glossary/advice", {
          text,
          context,
          region,
          origin,
          protectedRanges,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo analizar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details>
      <summary>Consultar variedad contextual sin modificar texto</summary>
      <form onSubmit={run} className="cms-panel">
        <fieldset disabled={busy}>
          <legend>Orientación, no reescritura ni ocultación de copia</legend>
          {error && <p role="alert">{error}</p>}
          <label>
            Texto para consultar
            <textarea
              aria-label="Texto para consultar"
              maxLength={20000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <label>
            Contexto de uso
            <select
              aria-label="Contexto de uso"
              value={context}
              onChange={(e) => setContext(e.target.value as typeof context)}
            >
              {contexts.map((c) => (
                <option key={c} value={c}>
                  {contextLabels[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Región de consulta
            <select
              aria-label="Región de consulta"
              value={region}
              onChange={(e) => setRegion(e.target.value as typeof region)}
            >
              <option value="MX">México</option>
              <option value="neutral">Neutral</option>
            </select>
          </label>
          <label>
            Origen del texto
            <select
              aria-label="Origen del texto"
              value={origin}
              onChange={(e) => setOrigin(e.target.value as typeof origin)}
            >
              <option value="unknown">Sin comprobar</option>
              <option value="own_draft">Borrador propio</option>
              <option value="third_party">Texto ajeno</option>
            </select>
          </label>
          <label>
            Otros nombres o hechos a conservar (uno por línea)
            <textarea
              aria-label="Otros nombres o hechos a conservar (uno por línea)"
              maxLength={2000}
              value={protectedText}
              onChange={(e) => setProtectedText(e.target.value)}
            />
          </label>
          <button>Consultar glosario aprobado</button>
        </fieldset>
      </form>
      {result && (
        <section>
          <p role="status">
            Texto sin modificar. {result.suggestions.length} sugerencias para revisar.
          </p>
          <p>{result.notice}</p>
          <p>Guía de referencia: {result.guideRevisionId ?? "No disponible"}.</p>
          <ul>
            {result.suggestions.map((s, i) => (
              <li key={i}>
                {s.lemma} → {s.alternative}. {s.explanation} · Revisión humana obligatoria ·{" "}
                {s.start}–{s.end} · versión {s.revisionId}
              </li>
            ))}
          </ul>
          <ul>
            {result.issues.map((s, i) => (
              <li key={i}>
                {s.lemma}: {s.reason}
              </li>
            ))}
          </ul>
          {result.truncated && <p>Cobertura parcial; no usar como comprobación exhaustiva.</p>}
        </section>
      )}
    </details>
  );
}
export function GlossaryManager() {
  const [query, setQuery] = useState({ q: "", category: "", state: "", page: 1 }),
    [draft, setDraft] = useState(""),
    [catalog, setCatalog] = useState<{
      records: GlossaryRecord[];
      total: number;
      pageSize: number;
    } | null>(null),
    [detail, setDetail] = useState<RecordDetail | null>(null),
    [editing, setEditing] = useState(false),
    [newTerm, setNewTerm] = useState(false),
    [guide, setGuide] = useState<
      (RecordDetail & { active: { data: Guide; id: string; revision_number: number } }) | null
    >(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const path = `/glossary?${new URLSearchParams({ q: query.q, page: String(query.page), ...(query.category ? { category: query.category } : {}), ...(query.state ? { state: query.state } : {}) })}`;
  const refresh = useCallback(async () => {
    const [c, g] = await Promise.all([
      cmsApi<NonNullable<typeof catalog>>(path),
      cmsApi<NonNullable<typeof guide>>("/glossary/guide"),
    ]);
    setCatalog(c);
    setGuide(g);
  }, [path]);
  useEffect(() => {
    void refresh().catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar."));
  }, [refresh]);
  const act = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fn();
      await refresh();
      setNotice(message);
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación fallida.");
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    setError("");
    try {
      setDetail(await cmsApi<RecordDetail>(`/glossary/${id}`));
      setEditing(false);
      setNewTerm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar.");
    }
  };
  const save = async (data: Term | Guide, note: string) => {
    try {
      await act(async () => {
        const r = await cmsApi<{ id: string }>("/glossary", {
          kind: detail?.record.kind ?? "term",
          id: detail?.record.id ?? null,
          version: detail?.record.lock_version ?? null,
          data,
          note,
        });
        await open(r.id);
      }, "Borrador guardado; requiere revisión antes de orientar el lenguaje.");
    } catch {
      /* act already exposes the error in the panel. */
    }
  };
  return (
    <section className="rss-normalization">
      <h2>Glosario editorial contextual</h2>
      <p>
        Precisión y variedad sin distorsión. No cambiar unidades, cifras, nombres propios,
        tecnicismos ni citas literales. No usar el glosario para ocultar copia.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <AdviceForm />
      {guide && (
        <details>
          <summary>Guía de estilo vigente y auditable</summary>
          <h3>
            {guide.active.data.title} · versión {guide.active.revision_number}
          </h3>
          {guide.active.data.sections.map((s, i) => (
            <div key={i}>
              <h4>{s.heading}</h4>
              <ul>
                {s.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
          <p>
            La política de protección del motor prevalece sobre cualquier recomendación editable. La
            guía inicial es autoría original del producto, no certificación externa.
          </p>
          <button
            disabled={busy}
            onClick={() => {
              setDetail(guide);
              setEditing(true);
              setNewTerm(false);
            }}
          >
            Proponer revisión de guía
          </button>
        </details>
      )}
      <DictionaryImport
        busy={busy}
        onRun={(body) =>
          act(
            () => cmsApi("/glossary/import", body),
            "Diccionario validado o importado; las entradas nuevas siguen pendientes.",
          )
        }
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery({ ...query, q: draft, page: 1 });
        }}
      >
        <fieldset disabled={busy}>
          <legend>Buscar términos</legend>
          <label>
            Buscar lema, definición o sinónimo
            <input maxLength={160} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <label>
            Filtrar categoría
            <select
              aria-label="Filtrar categoría"
              value={query.category}
              onChange={(e) => setQuery({ ...query, category: e.target.value, page: 1 })}
            >
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabels[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Filtrar estado
            <select
              aria-label="Filtrar estado"
              value={query.state}
              onChange={(e) => setQuery({ ...query, state: e.target.value, page: 1 })}
            >
              <option value="">Todos</option>
              {reviewStates.map((s) => (
                <option key={s} value={s}>
                  {stateLabels[s]}
                </option>
              ))}
            </select>
          </label>
          <button>Buscar términos</button>
          <button
            type="button"
            onClick={() => {
              setDetail(null);
              setNewTerm(true);
              setEditing(false);
            }}
          >
            Crear término
          </button>
        </fieldset>
      </form>
      {catalog && (
        <>
          <p>
            {catalog.total} términos · página {query.page} · máximo 50 por página.
          </p>
          {!catalog.records.length && <p>No hay términos para esta búsqueda.</p>}
          <ul className="cms-records">
            {catalog.records.map((r) => (
              <li key={r.id}>
                <h3>{(r.data as Term).lemma}</h3>
                <p>
                  {categoryLabels[(r.data as Term).category]} · {r.region} · {stateLabels[r.state]}{" "}
                  · revisión {r.revision_number}
                </p>
                <p>{(r.data as Term).definition}</p>
                <p>Última revisión: {date(r.reviewed_at)}.</p>
                <button disabled={busy} onClick={() => void open(r.id)}>
                  Abrir término {(r.data as Term).lemma}
                </button>
              </li>
            ))}
          </ul>
          <div className="cms-toolbar">
            <button
              disabled={busy || query.page === 1}
              onClick={() => setQuery({ ...query, page: query.page - 1 })}
            >
              Página anterior
            </button>
            <button
              disabled={busy || query.page * 50 >= catalog.total}
              onClick={() => setQuery({ ...query, page: query.page + 1 })}
            >
              Página siguiente
            </button>
          </div>
        </>
      )}
      {newTerm && <TermForm key="new" record={null} busy={busy} onSave={save} />}{" "}
      {detail && (
        <section className="cms-panel">
          <h3>
            Entrada seleccionada:{" "}
            {detail.record.kind === "term"
              ? (detail.record.data as Term).lemma
              : (detail.record.data as Guide).title}
          </h3>
          <p>Última revisión: {date(detail.record.reviewed_at)}.</p>
          <button disabled={busy} onClick={() => setEditing(true)}>
            Editar entrada seleccionada
          </button>
          {editing &&
            (detail.record.kind === "term" ? (
              <TermForm
                key={detail.record.current_revision_id}
                record={detail.record}
                busy={busy}
                onSave={save}
              />
            ) : (
              <GuideForm
                key={detail.record.current_revision_id}
                record={detail.record}
                busy={busy}
                onSave={save}
              />
            ))}
          <Reviews
            key={`${detail.record.id}:${detail.record.lock_version}`}
            detail={detail}
            busy={busy}
            onReview={async (decision, reason) => {
              try {
                await act(async () => {
                  await cmsApi(`/glossary/${detail.record.id}/review`, {
                    version: detail.record.lock_version,
                    revisionId: detail.record.current_revision_id,
                    decision,
                    reason,
                  });
                  await open(detail.record.id);
                }, "Decisión editorial registrada.");
              } catch {
                /* act already exposes the error in the panel. */
              }
            }}
          />
        </section>
      )}
    </section>
  );
}
