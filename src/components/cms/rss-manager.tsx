import { useEffect, useState, type FormEvent } from "react";
import { RssNormalization } from "./rss-normalization";
import {
  feedStateLabels,
  feedStates,
  errorLabels,
  type Feed,
  type FeedInput,
  type FeedDetail,
  sourceCandidates,
} from "@/features/rss/model";
import { cmsApi } from "./cms-api";
interface Category {
  id: string;
  name: string;
  slug: string;
}
interface Catalog {
  feeds: Feed[];
  categories: Category[];
  candidates: typeof sourceCandidates;
}
const initial = (categoryId: string): FeedInput => ({
  url: "",
  medium: "",
  kind: "other",
  language: "es",
  country: "CO",
  categoryId,
  license: "Pendiente de revisión",
  authorizationNote: "",
  authorized: false,
  allowSummaries: false,
  summaryLimit: 0,
  trust: 50,
  state: "pending",
  frequencyMinutes: 30,
  priority: 50,
});
const toInput = (feed: Feed): FeedInput => ({
  url: feed.url,
  medium: feed.medium,
  kind: feed.kind,
  language: feed.language,
  country: feed.country,
  categoryId: feed.category_id,
  license: feed.license,
  authorizationNote: feed.authorization_note,
  authorized: feed.authorized,
  allowSummaries: feed.allow_summaries,
  summaryLimit: feed.summary_limit,
  trust: feed.trust,
  state: feed.state,
  frequencyMinutes: feed.frequency_minutes,
  priority: feed.priority,
});
const date = (value: string | null) =>
  value ? new Date(value).toLocaleString("es-CO") : "Sin lecturas";
const errorText = (code: string | null) =>
  code
    ? (errorLabels[code] ??
      (/^HTTP_\d+$/.test(code)
        ? `Respuesta HTTP ${code.slice(5)}`
        : "Revisa la configuración y los logs."))
    : "";
function health(feed: Feed) {
  if (feed.state !== "active") return feedStateLabels[feed.state];
  if (feed.consecutive_errors) return "Con errores";
  if (!feed.last_success_at) return "Pendiente de primera lectura";
  if (
    Date.parse(feed.next_poll_at) <
    Date.now() - Math.max(600000, feed.frequency_minutes * 120000)
  )
    return "Lectura atrasada";
  return "Consulta correcta";
}
function FeedForm({
  feed,
  categories,
  preset,
  onSaved,
  onClose,
}: {
  feed: Feed | null;
  categories: Category[];
  preset: Partial<FeedInput> | null;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [value, setValue] = useState<FeedInput>(
    feed ? toInput(feed) : { ...initial(categories[0]?.id ?? ""), ...preset },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const patch = (part: Partial<FeedInput>) => setValue({ ...value, ...part });
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await cmsApi(
        feed ? `/rss/${feed.id}` : "/rss",
        feed ? { version: feed.lock_version, feed: value } : value,
      );
      await onSaved();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="cms-panel" onSubmit={submit}>
      <h3>{feed ? "Editar feed" : "Registrar feed"}</h3>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      <fieldset disabled={busy}>
        <legend>Identidad de la fuente</legend>
        <label>
          URL RSS/Atom HTTPS
          <input
            type="url"
            required
            value={value.url}
            onChange={(event) =>
              patch({
                url: event.target.value,
                ...(feed && event.target.value !== feed.url
                  ? {
                      authorized: false,
                      allowSummaries: false,
                      summaryLimit: 0,
                      state: "pending",
                      authorizationNote: "",
                    }
                  : {}),
              })
            }
          />
        </label>
        <p className="cms-help">
          Solo URLs públicas sin claves o tokens. Cambiar URL exige autorizar de nuevo.
        </p>
        <label>
          Medio
          <input
            required
            maxLength={160}
            value={value.medium}
            onChange={(event) => patch({ medium: event.target.value })}
          />
        </label>
        <div className="cms-grid">
          <label>
            Tipo de fuente
            <select
              value={value.kind}
              onChange={(event) => patch({ kind: event.target.value as FeedInput["kind"] })}
            >
              <option value="official">Oficial</option>
              <option value="specialist">Medio especializado</option>
              <option value="other">Otra</option>
            </select>
          </label>
          <label>
            Categoría
            <select
              value={value.categoryId}
              onChange={(event) => patch({ categoryId: event.target.value })}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Idioma
            <input
              required
              placeholder="es"
              value={value.language}
              onChange={(event) => patch({ language: event.target.value })}
            />
          </label>
          <label>
            País (código de dos letras)
            <input
              required
              maxLength={2}
              value={value.country}
              onChange={(event) => patch({ country: event.target.value.toUpperCase() })}
            />
          </label>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Licencia y permisos</legend>
        <label>
          Licencia o condiciones de uso
          <textarea
            required
            maxLength={1000}
            value={value.license}
            onChange={(event) => patch({ license: event.target.value })}
          />
        </label>
        <label>
          Evidencia de autorización
          <textarea
            maxLength={2000}
            value={value.authorizationNote}
            onChange={(event) => patch({ authorizationNote: event.target.value })}
          />
        </label>
        <label className="cms-check">
          <input
            type="checkbox"
            checked={value.authorized}
            onChange={(event) =>
              patch({
                authorized: event.target.checked,
                ...(!event.target.checked
                  ? { allowSummaries: false, summaryLimit: 0, state: "pending" }
                  : {}),
              })
            }
          />
          He comprobado la autorización para registrar títulos, fechas y enlaces
        </label>
        <label className="cms-check">
          <input
            type="checkbox"
            disabled={!value.authorized}
            checked={value.allowSummaries}
            onChange={(event) =>
              patch({
                allowSummaries: event.target.checked,
                summaryLimit: event.target.checked ? 300 : 0,
              })
            }
          />
          La licencia permite conservar resúmenes
        </label>
        {value.allowSummaries && (
          <label>
            Longitud máxima del resumen (caracteres)
            <input
              type="number"
              min={1}
              max={1000}
              value={value.summaryLimit}
              onChange={(event) => patch({ summaryLimit: Number(event.target.value) })}
            />
          </label>
        )}
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Monitoreo</legend>
        <div className="cms-grid">
          <label>
            Estado
            <select
              aria-label="Estado"
              value={value.state}
              onChange={(event) => patch({ state: event.target.value as FeedInput["state"] })}
            >
              {feedStates.map((state) => (
                <option key={state} value={state}>
                  {feedStateLabels[state]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Frecuencia (minutos)
            <input
              type="number"
              min={5}
              max={1440}
              value={value.frequencyMinutes}
              onChange={(event) => patch({ frequencyMinutes: Number(event.target.value) })}
            />
          </label>
          <label>
            Prioridad (0–100)
            <input
              type="number"
              min={0}
              max={100}
              value={value.priority}
              onChange={(event) => patch({ priority: Number(event.target.value) })}
            />
          </label>
          <label>
            Confianza editorial (0–100)
            <input
              type="number"
              min={0}
              max={100}
              value={value.trust}
              onChange={(event) => patch({ trust: Number(event.target.value) })}
            />
          </label>
        </div>
        <p className="cms-help">
          La confianza es una valoración del equipo; no verifica hechos ni concede permisos de
          publicación.
        </p>
        <div className="cms-toolbar">
          <button type="submit">{busy ? "Guardando…" : "Guardar feed"}</button>
          <button type="button" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </fieldset>
    </form>
  );
}
function ImportForm({
  categories,
  onSaved,
}: {
  categories: Category[];
  onSaved: () => Promise<void>;
}) {
  const [format, setFormat] = useState<"csv" | "opml">("csv");
  const [text, setText] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [language, setLanguage] = useState("es");
  const [country, setCountry] = useState("CO");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    rows: { url: string; medium: string; duplicate: boolean }[];
    created: number;
    duplicates: number;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const run = async (commit: boolean) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await cmsApi<NonNullable<typeof preview>>("/rss/import", {
        format,
        text,
        preview: !commit,
        defaults: { categoryId, language, country },
      });
      setPreview(result);
      if (commit) {
        setNotice(
          `Importados como pendientes: ${result.created}. Duplicados omitidos: ${result.duplicates}.`,
        );
        await onSaved();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Importación fallida.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="cms-panel">
      <h3>Importar CSV / OPML</h3>
      <p>
        Máximo 200 filas por archivo. Toda importación queda pendiente, sin autorización ni permiso
        para resúmenes.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="cms-notice">
          {notice}
        </p>
      )}
      <fieldset disabled={busy}>
        <legend>Archivo y valores por defecto</legend>
        <label>
          Formato
          <select
            value={format}
            onChange={(event) => {
              setFormat(event.target.value as typeof format);
              setPreview(null);
            }}
          >
            <option value="csv">CSV</option>
            <option value="opml">OPML</option>
          </select>
        </label>
        <label>
          Archivo
          <input
            type="file"
            accept={format === "csv" ? ".csv,text/csv" : ".opml,.xml,text/xml"}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (file) {
                if (file.size > 500000) {
                  setError("El archivo supera 500 KB.");
                  return;
                }
                setText(await file.text());
                setPreview(null);
              }
            }}
          />
        </label>
        <label>
          Contenido del archivo
          <textarea
            maxLength={500000}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setPreview(null);
            }}
          />
        </label>
        <p className="cms-help">
          CSV: url, medium, kind, language, country, category (slug), license, frequency_minutes,
          priority, trust. Obligatorios: url y medium. Las columnas de autorización no se admiten.
        </p>
        <div className="cms-grid">
          <label>
            Categoría por defecto
            <select
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPreview(null);
              }}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Idioma por defecto
            <input
              value={language}
              onChange={(event) => {
                setLanguage(event.target.value);
                setPreview(null);
              }}
            />
          </label>
          <label>
            País por defecto
            <input
              maxLength={2}
              value={country}
              onChange={(event) => {
                setCountry(event.target.value.toUpperCase());
                setPreview(null);
              }}
            />
          </label>
        </div>
        <div className="cms-toolbar">
          <button type="button" disabled={!text} onClick={() => run(false)}>
            Validar importación
          </button>
          <button type="button" disabled={!preview || !text} onClick={() => run(true)}>
            Importar pendientes
          </button>
        </div>
      </fieldset>
      {preview && (
        <div>
          <p>
            {preview.rows.length} filas válidas · {preview.duplicates} ya registradas
          </p>
          <ul>
            {preview.rows.map((row) => (
              <li key={row.url}>
                {row.medium} · {row.duplicate ? "Omitir duplicado" : "Nuevo pendiente"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
export function RssManager() {
  const [data, setData] = useState<Catalog | null>(null);
  const [editing, setEditing] = useState<Feed | null | undefined>(undefined);
  const [preset, setPreset] = useState<Partial<FeedInput> | null>(null);
  const [detail, setDetail] = useState<FeedDetail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [filter, setFilter] = useState("");
  const load = async () => setData(await cmsApi<Catalog>("/rss"));
  useEffect(() => {
    void load().catch((error) =>
      setError(error instanceof Error ? error.message : "No se pudo cargar el catálogo."),
    );
  }, []);
  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se completó la operación.");
    } finally {
      setBusy(false);
    }
  };
  const open = async (feed: Feed) =>
    act(async () => {
      setDetail(await cmsApi<FeedDetail>(`/rss/${feed.id}`));
    });
  const changeState = (feed: Feed, state: Feed["state"]) =>
    act(async () => {
      await cmsApi(`/rss/${feed.id}`, {
        version: feed.lock_version,
        feed: { ...toInput(feed), state },
      });
      setDetail(null);
      setNotice("Estado del feed actualizado.");
    });
  const poll = (feed: Feed) =>
    act(async () => {
      await cmsApi(`/rss/${feed.id}/poll`, {});
      setNotice("Solicitud encolada. La lectura la realiza el worker programado.");
    });
  return (
    <section>
      <h2>Fuentes RSS y Atom</h2>
      <p>
        La bandeja RSS registra metadatos autorizados para el trabajo editorial. No crea ni publica
        artículos automáticamente.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="cms-notice">
          {notice}
        </p>
      )}
      {!data ? (
        error ? null : (
          <p role="status">Cargando catálogo…</p>
        )
      ) : (
        <>
          <div className="cms-toolbar">
            <button
              disabled={busy}
              onClick={() => {
                setPreset(null);
                setEditing(null);
              }}
            >
              Añadir feed
            </button>
            <button onClick={() => setShowImport(!showImport)}>
              {showImport ? "Cerrar importación" : "Importar fuentes"}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await load();
                  if (detail) setDetail(await cmsApi<FeedDetail>(`/rss/${detail.feed.id}`));
                })
              }
            >
              Actualizar salud
            </button>
          </div>
          {showImport && <ImportForm categories={data.categories} onSaved={load} />}
          {editing !== undefined && (
            <FeedForm
              key={editing ? `${editing.id}-${editing.lock_version}` : JSON.stringify(preset)}
              feed={editing}
              preset={preset}
              categories={data.categories}
              onSaved={load}
              onClose={() => setEditing(undefined)}
            />
          )}
          <label>
            Filtrar por medio, host o estado
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </label>
          {!data.feeds.length && (
            <div className="cms-empty">
              No hay feeds registrados. Añade una fuente autorizada o importa un catálogo para
              revisar.
            </div>
          )}
          <ul className="cms-records">
            {data.feeds
              .filter((feed) =>
                `${feed.medium} ${feed.host} ${feedStateLabels[feed.state]}`
                  .toLocaleLowerCase("es")
                  .includes(filter.toLocaleLowerCase("es")),
              )
              .map((feed) => (
                <li key={feed.id}>
                  <span className="cms-badge">{health(feed)}</span>
                  <h3>{feed.medium}</h3>
                  <p className="rss-url">{feed.url}</p>
                  <p>
                    {feed.language} · {feed.country} · Prioridad {feed.priority} · Confianza
                    editorial {feed.trust}/100
                  </p>
                  <p>
                    Última consulta: {date(feed.last_checked_at)}
                    <br />
                    Última lectura de contenido: {date(feed.last_read_at)}
                    <br />
                    Próxima consulta: {new Date(feed.next_poll_at).toLocaleString("es-CO")} · Cada{" "}
                    {feed.frequency_minutes} min
                  </p>
                  <p>
                    {feed.item_count} entradas · {feed.pending_jobs} trabajos pendientes/en curso ·{" "}
                    {feed.consecutive_errors} errores consecutivos
                  </p>
                  {feed.last_error_code && (
                    <p className="cms-error">{errorText(feed.last_error_code)}</p>
                  )}
                  <div className="cms-toolbar">
                    <button
                      disabled={busy}
                      onClick={() => {
                        setPreset(null);
                        setEditing(feed);
                      }}
                    >
                      Editar feed
                    </button>
                    <button disabled={busy} onClick={() => open(feed)}>
                      Entradas y logs
                    </button>
                    <button
                      disabled={busy || feed.state !== "active" || !feed.authorized}
                      onClick={() => poll(feed)}
                    >
                      Encolar lectura
                    </button>
                    {feed.state === "active" && (
                      <button disabled={busy} onClick={() => changeState(feed, "paused")}>
                        Pausar
                      </button>
                    )}
                    {feed.state !== "disabled" && (
                      <button disabled={busy} onClick={() => changeState(feed, "disabled")}>
                        Dar de baja
                      </button>
                    )}
                  </div>
                </li>
              ))}
          </ul>
          {detail && (
            <section className="cms-panel">
              <h3>Salud de {detail.feed.medium}</h3>
              <button type="button" onClick={() => setDetail(null)}>
                Cerrar detalle
              </button>
              {detail.feed.effective_url && (
                <p className="rss-url">URL efectiva: {detail.feed.effective_url}</p>
              )}
              <h4>Últimas 100 consultas</h4>
              {!detail.runs.length && (
                <p>No hay lecturas ejecutadas. Encolar no equivale a consultar el origen.</p>
              )}
              <ul className="cms-records">
                {detail.runs.map((run) => (
                  <li key={run.id}>
                    {date(run.occurred_at)} ·{" "}
                    {{
                      read: "Contenido leído",
                      not_modified: "Sin cambios (304)",
                      redirect: "Redirección programada",
                      error: "Error",
                      cancelled: "Cancelado",
                    }[run.outcome] ?? run.outcome}
                    <p>
                      HTTP {run.http_status ?? "—"} · {run.duration_ms} ms · {run.entries_seen}{" "}
                      entradas · {run.added} nuevas · {run.updated} existentes · {run.warnings}{" "}
                      avisos
                    </p>
                    <p className="rss-url">{run.request_url}</p>
                    {run.error_code && <p>{errorText(run.error_code)}</p>}
                  </li>
                ))}
              </ul>
              <h4>Últimas 100 entradas</h4>
              {!detail.items.length && <p>No hay entradas registradas para esta fuente.</p>}
              <ul className="cms-records">
                {detail.items.map((item) => (
                  <li key={item.item_id}>
                    <h4>
                      <a href={item.reported_url} target="_blank" rel="noopener noreferrer">
                        {item.title}
                      </a>
                    </h4>
                    <p>
                      {item.published_at
                        ? date(item.published_at)
                        : "La fuente no proporcionó una fecha válida."}
                    </p>
                    {item.summary && <p>{item.summary}</p>}
                    <p className="rss-url">{item.reported_url}</p>
                    <RssNormalization item={item} />
                    {item.reported_url !== item.canonical_url && (
                      <p>El enlace del origen cambió; se conservó la identidad de la entrada.</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <details className="cms-panel">
            <summary>Fuentes oficiales y especializadas para evaluar</summary>
            <p>
              Referencias de descubrimiento, no feeds conectados. Confirma la URL RSS/Atom, la
              edición y sus condiciones antes de autorizar.
            </p>
            <ul className="cms-records">
              {data.candidates.map((candidate) => (
                <li key={candidate.name}>
                  <h3>{candidate.name}</h3>
                  <p>
                    {candidate.kind === "official" ? "Fuente oficial" : "Medio especializado"} ·{" "}
                    {candidate.language} · {candidate.country}
                  </p>
                  <p>{candidate.note}</p>
                  <a href={candidate.homepage} target="_blank" rel="noopener noreferrer">
                    Consultar sitio de la fuente
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setPreset({
                        medium: candidate.name,
                        kind: candidate.kind,
                        language: candidate.language,
                        country: candidate.country,
                      });
                      setEditing(null);
                    }}
                  >
                    Preparar alta de {candidate.name}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
