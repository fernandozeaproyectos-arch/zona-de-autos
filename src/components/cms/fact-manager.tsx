import { useEffect, useState, useCallback, type FormEvent } from "react";
import { cmsApi } from "./cms-api";
import type { EventBoard } from "../../features/events/service.server";
import type {
  FactCard,
  SourceInput,
  SourceView,
  ClaimInput,
  Gap,
} from "../../features/facts/model";
const kinds = {
  fact: "Hecho",
  date: "Fecha",
  figure: "Cifra",
  quote: "Declaración exacta",
  context: "Contexto",
  specification: "Especificación",
};
const confidence = {
  insufficient: "Evidencia insuficiente",
  single_source: "Una fuente; falta contraste",
  corroborated: "Fuentes independientes contrastadas por revisor",
  primary_reviewed: "Documento oficial comprobado por revisor",
};
const initialSource: SourceInput = {
  medium: "",
  url: "",
  documentType: "reporting",
  rssField: "title",
  publishedAt: null,
  excerpt: "",
  authorized: false,
  permissionsNote: "",
  termsUrl: "",
  permissionExpiresAt: null,
  checkedAt: null,
  organizationGroup: "",
  independenceConfirmed: false,
  independenceNote: "",
  officialConfirmed: false,
  officialNote: "",
  allowQuotes: false,
  quoteLimit: 0,
};
function SourceForm({
  source,
  onSave,
  busy,
}: {
  source: SourceView | null;
  onSave: (value: SourceInput) => Promise<void>;
  busy: boolean;
}) {
  const [value, setValue] = useState<SourceInput>(source?.data ?? initialSource);
  const patch = (p: Partial<SourceInput>) => setValue((v) => ({ ...v, ...p }));
  const text = (key: keyof SourceInput, label: string, max: number) => (
    <label>
      {label}
      <input
        value={String(value[key] ?? "")}
        maxLength={max}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  );
  const check = (
    key: "authorized" | "independenceConfirmed" | "officialConfirmed" | "allowQuotes",
    label: string,
  ) => (
    <label className="cms-check">
      <input
        type="checkbox"
        checked={value[key]}
        onChange={(e) =>
          patch({
            [key]: e.target.checked,
            ...(key === "authorized" && !e.target.checked
              ? { allowQuotes: false, quoteLimit: 0 }
              : {}),
          })
        }
      />
      {label}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onSave(value);
  };
  return (
    <form onSubmit={submit} className="cms-panel">
      <h3>{source ? "Revisar evidencia" : "Registrar documento revisado manualmente"}</h3>
      <p>
        No se descarga ni verifica externamente el documento. El revisor debe comprobar acceso,
        derechos, autoría y el fragmento; no registrar copias integrales.
      </p>
      <fieldset disabled={busy}>
        <legend>Fuente y acceso</legend>
        {text("medium", "Nombre de la fuente", 160)}
        {text("url", "URL de la evidencia", 2048)}
        <label>
          Tipo documental
          <select
            aria-label="Tipo documental"
            value={value.documentType}
            onChange={(e) => patch({ documentType: e.target.value as SourceInput["documentType"] })}
          >
            <option value="reporting">Información periodística</option>
            <option value="press_release">Comunicado oficial</option>
            <option value="specification">Especificación oficial</option>
            <option value="other">Otro</option>
          </select>
        </label>
        {source?.kind === "rss" ? (
          <label>
            Campo RSS permitido
            <select
              aria-label="Campo RSS permitido"
              value={value.rssField}
              onChange={(e) => patch({ rssField: e.target.value as "title" | "summary" })}
            >
              <option value="title">Título</option>
              <option value="summary">Resumen con permiso</option>
            </select>
          </label>
        ) : (
          <>
            <label>
              Fragmento permitido (máximo 600 caracteres)
              <textarea
                maxLength={600}
                value={value.excerpt}
                onChange={(e) => patch({ excerpt: e.target.value })}
              />
            </label>
            <label>
              Publicación ISO con zona, si se conoce
              <input
                value={value.publishedAt ?? ""}
                onChange={(e) => patch({ publishedAt: e.target.value || null })}
              />
            </label>
          </>
        )}
        {check("authorized", "He comprobado el permiso para utilizar esta evidencia")}
        {text("permissionsNote", "Evidencia de derechos y límites", 1000)}
        {text("termsUrl", "URL de términos o autorización", 2048)}
        <label>
          Permiso válido hasta (ISO con zona)
          <input
            value={value.permissionExpiresAt ?? ""}
            onChange={(e) => patch({ permissionExpiresAt: e.target.value || null })}
          />
        </label>
        <label>
          Comprobado manualmente (ISO con zona)
          <input
            value={value.checkedAt ?? ""}
            onChange={(e) => patch({ checkedAt: e.target.value || null })}
          />
        </label>
        <button type="button" onClick={() => patch({ checkedAt: new Date().toISOString() })}>
          Registrar comprobación de ahora
        </button>
        <fieldset>
          <legend>Procedencia e independencia</legend>
          {text("organizationGroup", "Grupo editorial u organismo responsable", 120)}
          {check(
            "independenceConfirmed",
            "He comprobado independencia editorial y origen de la información",
          )}
          {text("independenceNote", "Cómo se comprobó la independencia", 500)}
          {check("officialConfirmed", "He comprobado que es un documento oficial primario")}
          {text("officialNote", "Cómo se comprobó la autoría oficial", 500)}
        </fieldset>
        <fieldset>
          <legend>Declaraciones exactas</legend>
          {check("allowQuotes", "El permiso permite citas exactas atribuidas")}
          <label>
            Límite de cita (0–250 caracteres)
            <input
              type="number"
              min={0}
              max={250}
              value={value.quoteLimit}
              onChange={(e) => patch({ quoteLimit: Number(e.target.value) })}
            />
          </label>
        </fieldset>
        <button>Guardar evidencia</button>
      </fieldset>
    </form>
  );
}
function ClaimForm({
  sources,
  busy,
  onSave,
}: {
  sources: SourceView[];
  busy: boolean;
  onSave: (data: ClaimInput) => Promise<void>;
}) {
  const [value, setValue] = useState<ClaimInput>({
    kind: "fact",
    subject: "",
    predicate: "",
    scope: "",
    value: "",
    unit: "",
    statement: "",
    important: true,
    citations: [],
    quote: null,
  });
  const patch = (p: Partial<ClaimInput>) => setValue((v) => ({ ...v, ...p }));
  const text = (
    key: "subject" | "predicate" | "scope" | "value" | "unit" | "statement",
    label: string,
    max: number,
  ) => (
    <label>
      {label}
      <input
        maxLength={max}
        value={value[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  );
  return (
    <details>
      <summary>Añadir afirmación pendiente</summary>
      <form
        className="cms-panel"
        onSubmit={(e) => {
          e.preventDefault();
          void onSave(value);
        }}
      >
        <fieldset disabled={busy}>
          <legend>Afirmación estructurada, sin prosa generada</legend>
          <label>
            Clase de afirmación
            <select
              aria-label="Clase de afirmación"
              value={value.kind}
              onChange={(e) =>
                patch({
                  kind: e.target.value as ClaimInput["kind"],
                  value: "",
                  statement: "",
                  quote: null,
                })
              }
            >
              {Object.entries(kinds).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {text(
            "subject",
            value.kind === "quote" ? "Persona u organismo que declaró" : "Sujeto",
            120,
          )}
          {text("predicate", "Propiedad o hecho concreto", 120)}
          {text("scope", "Ámbito: fecha, versión, mercado o contexto", 160)}
          {value.kind !== "quote" && (
            <>
              {text("value", "Valor declarado", 300)}
              {text("unit", "Unidad (obligatoria para cifras)", 40)}
              {text("statement", "Afirmación en palabras propias", 600)}
            </>
          )}
          <label className="cms-check">
            <input
              type="checkbox"
              checked={value.important}
              onChange={(e) => patch({ important: e.target.checked })}
            />
            Afirmación importante
          </label>
          <fieldset>
            <legend>Fuentes de apoyo y contraste</legend>
            {sources.map((s) => {
              const citation = value.citations.find((c) => c.sourceId === s.id);
              return (
                <div key={s.id}>
                  <label className="cms-check">
                    <input
                      type="checkbox"
                      checked={!!citation}
                      onChange={(e) =>
                        patch({
                          citations: e.target.checked
                            ? [...value.citations, { sourceId: s.id, stance: "supports" }]
                            : value.citations.filter((c) => c.sourceId !== s.id),
                        })
                      }
                    />
                    {s.data.medium} · {s.id.slice(0, 8)} ·{" "}
                    {s.available ? "Disponible" : "Pendiente o no disponible"}
                  </label>
                  {citation && (
                    <label>
                      Relación de {s.data.medium}
                      <select
                        aria-label={`Relación ${s.id}`}
                        value={citation.stance}
                        onChange={(e) =>
                          patch({
                            citations: value.citations.map((c) =>
                              c.sourceId === s.id
                                ? {
                                    ...c,
                                    stance: e.target.value as
                                      "supports" | "contradicts" | "context",
                                  }
                                : c,
                            ),
                          })
                        }
                      >
                        <option value="supports">Apoya</option>
                        <option value="contradicts">Contradice</option>
                        <option value="context">Solo contexto</option>
                      </select>
                    </label>
                  )}
                </div>
              );
            })}
          </fieldset>
          {value.kind === "quote" && (
            <fieldset>
              <legend>Rango de cita exacta (índices UTF-16, fin excluido)</legend>
              <p>
                No pegar otra copia de la declaración. Se recupera solo del fragmento permitido y se
                atribuye a la persona indicada.
              </p>
              <label>
                Evidencia de la cita
                <select
                  aria-label="Evidencia de la cita"
                  value={value.quote?.sourceId ?? ""}
                  onChange={(e) =>
                    patch({
                      quote: e.target.value ? { sourceId: e.target.value, start: 0, end: 1 } : null,
                    })
                  }
                >
                  <option value="">Seleccionar evidencia</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.data.medium} · {s.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
              {value.quote && (
                <>
                  <label>
                    Inicio de cita
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={value.quote.start}
                      onChange={(e) =>
                        patch({ quote: { ...value.quote!, start: Number(e.target.value) } })
                      }
                    />
                  </label>
                  <label>
                    Fin de cita
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={value.quote.end}
                      onChange={(e) =>
                        patch({ quote: { ...value.quote!, end: Number(e.target.value) } })
                      }
                    />
                  </label>
                  <p>
                    Vista previa:{" "}
                    {sources
                      .find((s) => s.id === value.quote!.sourceId)
                      ?.text.slice(value.quote.start, value.quote.end)}
                  </p>
                </>
              )}
            </fieldset>
          )}
          <button>Registrar afirmación pendiente</button>
        </fieldset>
      </form>
    </details>
  );
}
function GapsForm({
  gaps,
  busy,
  onSave,
}: {
  gaps: Gap[];
  busy: boolean;
  onSave: (gaps: Gap[]) => Promise<void>;
}) {
  const [value, setValue] = useState(gaps),
    [description, setDescription] = useState("");
  return (
    <details>
      <summary>Contexto pendiente y lagunas</summary>
      <fieldset disabled={busy}>
        <legend>Lagunas documentadas</legend>
        {value.map((g, i) => (
          <div key={i}>
            <p>{g.description}</p>
            <label className="cms-check">
              <input
                type="checkbox"
                checked={g.resolved}
                onChange={(e) =>
                  setValue((v) =>
                    v.map((x, n) => (n === i ? { ...x, resolved: e.target.checked } : x)),
                  )
                }
              />
              Resolver laguna {i + 1}
            </label>
            <label>
              Motivo laguna {i + 1}
              <input
                maxLength={500}
                value={g.resolution}
                onChange={(e) =>
                  setValue((v) =>
                    v.map((x, n) => (n === i ? { ...x, resolution: e.target.value } : x)),
                  )
                }
              />
            </label>
          </div>
        ))}
        <label>
          Nueva laguna
          <textarea
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <button
          disabled={!description.trim()}
          onClick={() => {
            setValue([...value, { description, blocking: true, resolved: false, resolution: "" }]);
            setDescription("");
          }}
        >
          Añadir laguna bloqueante
        </button>
        <button onClick={() => void onSave(value)}>Guardar lagunas</button>
      </fieldset>
    </details>
  );
}
function Workspace({ eventId }: { eventId: string }) {
  const [card, setCard] = useState<FactCard | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<string | null | undefined>(undefined),
    [reasons, setReasons] = useState<Record<string, string>>({}),
    [sensitiveReason, setSensitiveReason] = useState("");
  const load = useCallback(async () => {
    setCard(await cmsApi<FactCard | null>(`/facts/${eventId}`));
  }, [eventId]);
  useEffect(() => {
    void load()
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar."))
      .finally(() => setLoading(false));
  }, [load]);
  const act = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación fallida.");
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <p>Cargando ficha factual…</p>;
  return (
    <section className="rss-normalization">
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <button
        disabled={busy}
        onClick={() =>
          void act(
            () => cmsApi(`/facts/${eventId}/build`, {}),
            "Ficha sincronizada; ninguna afirmación se verifica automáticamente.",
          )
        }
      >
        Crear o actualizar ficha
      </button>
      {!card ? (
        <p>Sin ficha factual. La redacción automática está bloqueada.</p>
      ) : (
        <>
          <h3>Ficha: {card.title}</h3>
          <p>
            Versión {card.version}.{" "}
            <strong>
              {card.gate.allowed
                ? "Ficha apta para preparar datos de redacción"
                : "Abstención: no redactar automáticamente"}
            </strong>
          </p>
          <ul>
            {card.gate.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {!!card.risks.length && (
            <p>
              Revisión humana sensible: {card.risks.join(", ")} ·{" "}
              {card.sensitiveReviewCurrent ? "Vigente" : "Pendiente"}
            </p>
          )}
          <h4>Fuentes y evidencia permitida</h4>
          <ul className="cms-records">
            {card.sources.map((s) => (
              <li key={s.id}>
                <strong>{s.data.medium}</strong> ·{" "}
                {s.kind === "rss"
                  ? "Metadatos RSS"
                  : "Documento registrado manualmente, sin descarga externa"}
                <p>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="rss-url">
                    {s.url}
                  </a>
                </p>
                <p>
                  Publicación: {s.publishedAt ?? "Desconocida"}. Observación: {s.observedAt}.
                </p>
                <p>{s.available ? "Evidencia autorizada vigente" : s.reasons.join(" ")}</p>
                <blockquote>{s.text || "Sin fragmento disponible."}</blockquote>
                <p>
                  Organización: {s.data.organizationGroup || "Independencia no comprobada"}. Autoría
                  oficial: {s.data.officialConfirmed ? "Comprobada por revisor" : "No comprobada"}.
                </p>
                <button disabled={busy} onClick={() => setEditing(s.id)}>
                  Revisar evidencia {s.id.slice(0, 8)}
                </button>
              </li>
            ))}
          </ul>
          <button disabled={busy} onClick={() => setEditing(null)}>
            Registrar documento manual
          </button>
          {editing !== undefined && (
            <SourceForm
              key={`${card.version}:${editing}`}
              source={card.sources.find((s) => s.id === editing) ?? null}
              busy={busy}
              onSave={(data) =>
                act(async () => {
                  await cmsApi(`/facts/${eventId}/sources`, {
                    version: card.version,
                    id: editing,
                    data,
                  });
                  setEditing(undefined);
                }, "Evidencia guardada; revisar vigencia de las afirmaciones.")
              }
            />
          )}
          <h4>Afirmaciones y atribución</h4>
          {!card.claims.length && (
            <p>
              No hay afirmaciones verificadas. Los títulos RSS son candidatos, no hechos
              comprobados.
            </p>
          )}
          <ul className="cms-records">
            {card.claims.map((c) => (
              <li key={c.id}>
                <strong>
                  {kinds[c.data.kind]}:{" "}
                  {c.data.kind === "quote"
                    ? `${c.data.subject}: «${c.quoteText ?? "cita no disponible"}»`
                    : c.data.statement}
                </strong>
                <p>
                  {c.data.scope} · {c.data.value} {c.data.unit}
                </p>
                <p>
                  {c.review === "pending"
                    ? "Pendiente"
                    : c.review === "rejected"
                      ? "Rechazada"
                      : c.verificationCurrent
                        ? "Verificada por revisor"
                        : "Verificación desactualizada"}{" "}
                  · {confidence[c.confidence]}
                </p>
                {c.reviewReason && <p>Motivo: {c.reviewReason}</p>}
                <ul>
                  {c.issues.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
                <ul>
                  {c.data.citations.map((citation) => {
                    const s = card.sources.find((s) => s.id === citation.sourceId);
                    return (
                      <li key={citation.sourceId}>
                        {citation.stance === "supports"
                          ? "Apoya"
                          : citation.stance === "contradicts"
                            ? "Contradice"
                            : "Contexto"}
                        :{" "}
                        {s ? (
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {s.data.medium}
                          </a>
                        ) : (
                          "Fuente no disponible"
                        )}
                      </li>
                    );
                  })}
                </ul>
                <label>
                  Motivo de revisión {c.id.slice(0, 8)}
                  <input
                    maxLength={500}
                    value={reasons[c.id] ?? ""}
                    onChange={(e) => setReasons({ ...reasons, [c.id]: e.target.value })}
                  />
                </label>
                <button
                  disabled={busy || (reasons[c.id]?.trim().length ?? 0) < 5}
                  onClick={() =>
                    void act(
                      () =>
                        cmsApi(`/facts/${eventId}/review`, {
                          version: card.version,
                          id: c.id,
                          review: "verified",
                          reason: reasons[c.id],
                        }),
                      "Revisión humana registrada.",
                    )
                  }
                >
                  Verificar afirmación
                </button>
                <button
                  disabled={busy || (reasons[c.id]?.trim().length ?? 0) < 5}
                  onClick={() =>
                    void act(
                      () =>
                        cmsApi(`/facts/${eventId}/review`, {
                          version: card.version,
                          id: c.id,
                          review: "rejected",
                          reason: reasons[c.id],
                        }),
                      "Afirmación rechazada; no se usará para redactar.",
                    )
                  }
                >
                  Rechazar afirmación
                </button>
              </li>
            ))}
          </ul>
          <ClaimForm
            key={`claim:${card.version}`}
            sources={card.sources}
            busy={busy}
            onSave={(data) =>
              act(
                () => cmsApi(`/facts/${eventId}/claims`, { version: card.version, data }),
                "Afirmación pendiente registrada.",
              )
            }
          />
          <h4>Discrepancias</h4>
          {card.conflicts.length ? (
            <ul>
              {card.conflicts.map((c) => (
                <li key={c.key}>
                  {c.description} Afirmaciones: {c.claimIds.join(", ")}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              No se detectaron contradicciones estructuradas; no equivale a una comprobación
              exhaustiva.
            </p>
          )}
          <p>
            Resolver diferencias exige revisar el ámbito o rechazar la afirmación incorrecta con
            motivo y registrar la sustitución; no se resuelven por mayoría.
          </p>
          <GapsForm
            key={`gaps:${card.version}`}
            gaps={card.gaps}
            busy={busy}
            onSave={(gaps) =>
              act(
                () => cmsApi(`/facts/${eventId}/gaps`, { version: card.version, gaps }),
                "Lagunas actualizadas.",
              )
            }
          />
          {!!card.risks.length && (
            <fieldset disabled={busy}>
              <legend>Revisión humana de seguridad, accidentes, litigios y retiros</legend>
              <label>
                Conclusión de revisión sensible
                <textarea
                  minLength={10}
                  maxLength={500}
                  value={sensitiveReason}
                  onChange={(e) => setSensitiveReason(e.target.value)}
                />
              </label>
              <button
                disabled={sensitiveReason.trim().length < 10}
                onClick={() =>
                  void act(
                    () =>
                      cmsApi(`/facts/${eventId}/sensitive`, {
                        version: card.version,
                        reason: sensitiveReason,
                      }),
                    "Revisión sensible registrada para la evidencia actual.",
                  )
                }
              >
                Registrar revisión sensible
              </button>
            </fieldset>
          )}
          <button
            disabled={busy}
            onClick={() =>
              void act(async () => {
                const result = await cmsApi<{
                  allowed: boolean;
                  reasons: string[];
                  claims: unknown[];
                }>(`/facts/${eventId}/prepare`, {});
                if (!result.allowed) throw new Error(`Abstención: ${result.reasons.join(" ")}`);
              }, "Datos factuales preparados; no se generó prosa ni se publicó contenido.")
            }
          >
            Comprobar permiso de redacción
          </button>
        </>
      )}
    </section>
  );
}
export function FactManager() {
  const [events, setEvents] = useState<EventBoard["events"]>([]),
    [eventId, setEventId] = useState(""),
    [error, setError] = useState("");
  const load = async () => {
    try {
      setEvents((await cmsApi<EventBoard>("/events")).events);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de carga.");
    }
  };
  useEffect(() => {
    void load();
  }, []);
  return (
    <section>
      <h2>Fichas factuales y verificación</h2>
      <p>
        Evidencia antes de prosa. La verificación e independencia se documentan por revisores
        humanos; no hay consultas externas ni generación IA operativas.
      </p>
      {error && <p role="alert">{error}</p>}
      <button onClick={() => void load()}>Actualizar lista de acontecimientos</button>
      <label>
        Acontecimiento de la ficha
        <select
          aria-label="Acontecimiento de la ficha"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
        >
          <option value="">Selecciona un acontecimiento</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} · {e.id.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
      {!events.length && (
        <p>Sin acontecimientos disponibles. Agrupa primero fuentes autorizadas.</p>
      )}
      {eventId && <Workspace key={eventId} eventId={eventId} />}
    </section>
  );
}
