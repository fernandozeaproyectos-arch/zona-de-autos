import { SeoFields } from "./seo-fields";
import { useEffect, useState, type FormEvent } from "react";
import type { Actor, References } from "@/features/cms/model";
import { isReviewer } from "@/features/cms/model";
import {
  kinds,
  kindLabels,
  countries,
  currencies,
  specKeys,
  specDefinitions,
  vehicleUrl,
  type VehicleDocument,
  type Evidence,
  type VehicleKind,
  type VehicleSource,
} from "@/features/vehicles/model";
import type { vehicleBoard, vehicleDetail } from "@/features/vehicles/service.server";
import { cmsApi } from "./cms-api";
type Board = Awaited<ReturnType<typeof vehicleBoard>>;
type Detail = Awaited<ReturnType<typeof vehicleDetail>>;
const emptyEvidence: Evidence = { sourceRevisionId: "", locator: "", observedAt: "" };
const blank = (): VehicleDocument => ({
  name: "",
  nameEvidence: { ...emptyEvidence },
  summary: "",
  summaryEvidence: null,
  yearStart: null,
  yearEnd: null,
  yearEvidence: null,
  modelYears: [],
  modelYearsEvidence: null,
  specifications: [],
  equipment: [],
  prices: [],
  gallery: [],
});
const emptySource: VehicleSource = {
  title: "",
  url: "",
  license: "",
  authorizationNote: "",
  authorized: false,
  checkedAt: null,
  expiresAt: null,
};
const localInput = (v: string | null) =>
  v
    ? new Date(Date.parse(v) - new Date(v).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : "";
const isoInput = (v: string) => (v ? new Date(v).toISOString() : null);
export function VehicleManager({ actor, refs }: { actor: Actor; refs: References }) {
  const [board, setBoard] = useState<Board | null>(null),
    [detail, setDetail] = useState<Detail | null>(null),
    [editing, setEditing] = useState(false),
    [doc, setDoc] = useState<VehicleDocument>(blank),
    [modelYearsText, setModelYearsText] = useState(""),
    [kind, setKind] = useState<VehicleKind>("brand"),
    [parent, setParent] = useState(""),
    [slug, setSlug] = useState(""),
    [evidence, setEvidence] = useState<Evidence>({ ...emptyEvidence }),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [source, setSource] = useState<VehicleSource>({ ...emptySource }),
    [sourceId, setSourceId] = useState(""),
    [sourceVersion, setSourceVersion] = useState(0),
    [sourceReason, setSourceReason] = useState("");
  const reviewer = isReviewer(actor.role);
  const unsaved = detail
    ? JSON.stringify(doc) !==
      JSON.stringify(detail.revisions.find((r) => r.id === detail.current_revision_id)?.document)
    : true;
  const load = async () => setBoard(await cmsApi<Board>("/vehicles"));
  useEffect(() => {
    let live = true;
    void cmsApi<Board>("/vehicles")
      .then((b) => {
        if (live) setBoard(b);
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : "No se pudo cargar el catálogo.");
      });
    return () => {
      live = false;
    };
  }, []);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación no disponible.");
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    const d = await cmsApi<Detail>(`/vehicles/${id}`);
    setDetail(d);
    const current = d.revisions.find((r) => r.id === d.current_revision_id)!
      .document as VehicleDocument;
    setDoc(current);
    setModelYearsText(current.modelYears.join(","));
    setEvidence(current.nameEvidence);
    setKind(d.kind);
    setParent(d.parent_id ?? "");
    setSlug(d.slug);
    setReason("");
    setEditing(true);
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void act(async () => {
      const result = await cmsApi<{ id: string }>("/vehicles", {
        ...(detail ? { id: detail.id, version: detail.lock_version } : {}),
        kind,
        parentId: kind === "brand" ? null : parent,
        slug,
        document: doc,
        reason,
      });
      await open(result.id);
      setNotice("Revisión guardada. Requiere verificación independiente antes de hacerse pública.");
    });
  };
  const review = (decision: "publish" | "reject" | "withdraw") =>
    void act(async () => {
      await cmsApi(`/vehicles/${detail!.id}/review`, {
        version: detail!.lock_version,
        decision,
        reason,
      });
      await open(detail!.id);
      setNotice("Decisión editorial guardada con trazabilidad.");
    });
  const scope = (
    country: string | null,
    year: number | null,
    onChange: (country: string | null, year: number | null) => void,
  ) => (
    <div className="cms-toolbar">
      <label>
        País del dato
        <select value={country ?? ""} onChange={(e) => onChange(e.target.value || null, year)}>
          <option value="">No especificado</option>
          {countries.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Año modelo del dato
        <input
          type="number"
          min={1886}
          max={2100}
          value={year ?? ""}
          onChange={(e) => onChange(country, e.target.value ? Number(e.target.value) : null)}
        />
      </label>
    </div>
  );
  return (
    <section>
      <h2>Catálogo de vehículos</h2>
      <p>
        Marcas, modelos, generaciones y versiones con evidencia. No hay datos comerciales ni
        catálogos de terceros precargados.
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
      {!board ? (
        <p>Cargando catálogo…</p>
      ) : (
        <>
          {reviewer && (
            <details>
              <summary>Fuentes y licencias del catálogo</summary>
              <p>
                Revisar o revocar una fuente conserva su historial e impide mostrar fichas con
                evidencia de una revisión anterior hasta que se vuelvan a verificar.
              </p>
              <label>
                Fuente para editar
                <select
                  value={sourceId}
                  onChange={(e) => {
                    const s = board.sources.find((s) => s.id === e.target.value);
                    setSourceId(s?.id ?? "");
                    setSourceVersion(s?.lock_version ?? 0);
                    setSource(s?.data ?? { ...emptySource });
                  }}
                >
                  <option value="">Nueva fuente</option>
                  {board.sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.data.title} · v{s.version}
                    </option>
                  ))}
                </select>
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    await cmsApi("/vehicles/sources", {
                      ...(sourceId ? { id: sourceId, version: sourceVersion } : {}),
                      data: source,
                      reason: sourceReason,
                    });
                    setSourceId("");
                    setSource({ ...emptySource });
                    setSourceVersion(0);
                    setNotice("Fuente guardada con una nueva revisión.");
                  });
                }}
              >
                <fieldset disabled={busy}>
                  <legend>Permiso documentado</legend>
                  {(
                    [
                      { key: "title", label: "Nombre de la fuente" },
                      { key: "url", label: "URL HTTPS de la fuente" },
                      { key: "license", label: "Licencia o términos" },
                      { key: "authorizationNote", label: "Evidencia de autorización" },
                    ] as const
                  ).map((f) => (
                    <label key={f.key}>
                      {f.label}
                      <input
                        required={f.key !== "authorizationNote"}
                        type={f.key === "url" ? "url" : "text"}
                        value={source[f.key]}
                        onChange={(e) => setSource({ ...source, [f.key]: e.target.value })}
                      />
                    </label>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={source.authorized}
                      onChange={(e) => setSource({ ...source, authorized: e.target.checked })}
                    />
                    Uso autorizado comprobado
                  </label>
                  <label>
                    Comprobación (hora del navegador)
                    <input
                      type="datetime-local"
                      value={localInput(source.checkedAt)}
                      onChange={(e) =>
                        setSource({ ...source, checkedAt: isoInput(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Expiración del permiso (hora del navegador)
                    <input
                      type="datetime-local"
                      value={localInput(source.expiresAt)}
                      onChange={(e) =>
                        setSource({ ...source, expiresAt: isoInput(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Motivo de cambio de fuente
                    <input
                      required
                      minLength={10}
                      maxLength={1000}
                      value={sourceReason}
                      onChange={(e) => setSourceReason(e.target.value)}
                    />
                  </label>
                  <button>Guardar fuente del catálogo</button>
                </fieldset>
              </form>
            </details>
          )}
          <div className="cms-toolbar">
            <button
              disabled={busy}
              onClick={() => {
                setDetail(null);
                setDoc(blank());
                setModelYearsText("");
                setKind("brand");
                setParent("");
                setSlug("");
                setEvidence({ ...emptyEvidence });
                setReason("");
                setEditing(true);
              }}
            >
              Nueva ficha
            </button>
            <button disabled={busy} onClick={() => void act(load)}>
              Actualizar catálogo
            </button>
          </div>
          {!editing ? (
            board.entities.length ? (
              <ul className="cms-records">
                {board.entities.map((v) => (
                  <li key={v.id}>
                    <div>
                      <h3>{v.name}</h3>
                      <p>
                        {kindLabels[v.kind as VehicleKind]} ·{" "}
                        {v.published_revision_id
                          ? "Con revisión publicada; visibilidad sujeta a fuentes/padres"
                          : "Borrador"}
                      </p>
                    </div>
                    <button onClick={() => void act(() => open(v.id))}>Editar ficha</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No hay fichas en el catálogo.</p>
            )
          ) : (
            <>
              <form onSubmit={save}>
                <fieldset disabled={busy}>
                  <legend>
                    {detail ? "Editar revisión de vehículo" : "Crear ficha de vehículo"}
                  </legend>
                  <fieldset disabled={!!detail}>
                    <legend>Identidad estable</legend>
                    <label>
                      Nivel
                      <select
                        value={kind}
                        onChange={(e) => {
                          setKind(e.target.value as VehicleKind);
                          setParent("");
                          setDoc(blank());
                          setModelYearsText("");
                        }}
                      >
                        {kinds.map((k) => (
                          <option key={k} value={k}>
                            {kindLabels[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {kind !== "brand" && (
                      <label>
                        Ficha padre
                        <select required value={parent} onChange={(e) => setParent(e.target.value)}>
                          <option value="">Seleccionar</option>
                          {board.parents
                            .filter(
                              (p) =>
                                p.kind ===
                                (
                                  {
                                    model: "brand",
                                    generation: "model",
                                    variant: "generation",
                                  } as Record<string, string>
                                )[kind],
                            )
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    <label>
                      Slug de identidad
                      <input
                        required
                        pattern="[a-z0-9]+(-[a-z0-9]+)*"
                        maxLength={100}
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                      />
                    </label>
                  </fieldset>
                  <label>
                    Nombre del vehículo
                    <input
                      required
                      maxLength={160}
                      value={doc.name}
                      onChange={(e) => setDoc({ ...doc, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Resumen documentado
                    <textarea
                      maxLength={1500}
                      value={doc.summary}
                      onChange={(e) =>
                        setDoc({
                          ...doc,
                          summary: e.target.value,
                          summaryEvidence: doc.summaryEvidence ?? evidence,
                        })
                      }
                    />
                  </label>
                  <fieldset>
                    <legend>Evidencia seleccionada</legend>
                    <label>
                      Revisión de fuente
                      <select
                        aria-label="Revisión de fuente"
                        value={evidence.sourceRevisionId}
                        onChange={(e) =>
                          setEvidence({ ...evidence, sourceRevisionId: e.target.value })
                        }
                      >
                        <option value="">Seleccionar una fuente</option>
                        {board.sources.map((s) => (
                          <option key={s.revision_id} value={s.revision_id}>
                            {s.data.title} · v{s.version} ·{" "}
                            {s.data.authorized ? "Autorizada" : "Sin autorización"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Ubicación del dato en la fuente
                      <input
                        maxLength={250}
                        value={evidence.locator}
                        onChange={(e) => setEvidence({ ...evidence, locator: e.target.value })}
                      />
                    </label>
                    <label>
                      Fecha de observación (hora del navegador)
                      <input
                        type="datetime-local"
                        value={localInput(evidence.observedAt || null)}
                        onChange={(e) =>
                          setEvidence({ ...evidence, observedAt: isoInput(e.target.value) ?? "" })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDoc({
                          ...doc,
                          nameEvidence: evidence,
                          summaryEvidence: doc.summary ? evidence : null,
                          yearEvidence:
                            doc.yearStart !== null || doc.yearEnd !== null ? evidence : null,
                          modelYearsEvidence: doc.modelYears.length ? evidence : null,
                          specifications: doc.specifications.map((s) => ({
                            ...s,
                            evidence: s.value === null ? s.evidence : evidence,
                          })),
                          equipment: doc.equipment.map((s) => ({
                            ...s,
                            evidence: s.status === "unknown" ? s.evidence : evidence,
                          })),
                          prices: doc.prices.map((p) => ({
                            ...p,
                            evidence: p.amountMinor === null ? p.evidence : evidence,
                          })),
                          gallery: doc.gallery.map((g) => ({ ...g, evidence })),
                        })
                      }
                    >
                      Aplicar evidencia seleccionada a los datos de esta revisión
                    </button>
                    <p>
                      Solo aplica esta evidencia si el documento respalda todos esos datos. Las
                      revisiones previas se conservan.
                    </p>
                  </fieldset>
                  <label>
                    Año inicial documentado
                    <input
                      type="number"
                      min={1886}
                      max={2100}
                      value={doc.yearStart ?? ""}
                      onChange={(e) =>
                        setDoc({
                          ...doc,
                          yearStart: e.target.value ? Number(e.target.value) : null,
                          yearEvidence: evidence,
                        })
                      }
                    />
                  </label>
                  <label>
                    Año final documentado
                    <input
                      type="number"
                      min={1886}
                      max={2100}
                      value={doc.yearEnd ?? ""}
                      onChange={(e) =>
                        setDoc({
                          ...doc,
                          yearEnd: e.target.value ? Number(e.target.value) : null,
                          yearEvidence: evidence,
                        })
                      }
                    />
                  </label>
                  {kind === "variant" && (
                    <>
                      <label>
                        Años modelo (separados por coma)
                        <input
                          value={modelYearsText}
                          onChange={(e) => {
                            setModelYearsText(e.target.value);
                            setDoc({
                              ...doc,
                              modelYears: e.target.value
                                ? e.target.value.split(",").map((v) => Number(v.trim()))
                                : [],
                              modelYearsEvidence: evidence,
                            });
                          }}
                        />
                      </label>
                      <fieldset>
                        <legend>Especificaciones, desempeño, consumo y seguridad</legend>
                        {doc.specifications.map((s, i) => {
                          const def = specDefinitions[s.key],
                            patch = (v: Partial<typeof s>) =>
                              setDoc({
                                ...doc,
                                specifications: doc.specifications.map((x, j) =>
                                  i === j ? { ...x, ...v, evidence } : x,
                                ),
                              });
                          return (
                            <fieldset key={i}>
                              <legend>Dato {i + 1}</legend>
                              <label>
                                Especificación
                                <select
                                  value={s.key}
                                  onChange={(e) =>
                                    patch({ key: e.target.value as typeof s.key, value: null })
                                  }
                                >
                                  {specKeys.map((k) => (
                                    <option key={k} value={k}>
                                      {specDefinitions[k].label} (
                                      {specDefinitions[k].unit || "sin unidad"})
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label>
                                Valor
                                {def.type === "boolean" ? (
                                  <select
                                    value={s.value === null ? "" : String(s.value)}
                                    onChange={(e) =>
                                      patch({
                                        value:
                                          e.target.value === "" ? null : e.target.value === "true",
                                      })
                                    }
                                  >
                                    <option value="">No disponible</option>
                                    <option value="true">Sí</option>
                                    <option value="false">No</option>
                                  </select>
                                ) : (
                                  <input
                                    type={def.type === "string" ? "text" : "number"}
                                    step={def.type === "integer" ? 1 : "any"}
                                    min={0}
                                    max={def.max}
                                    placeholder="No disponible"
                                    value={s.value === null ? "" : String(s.value)}
                                    onChange={(e) =>
                                      patch({
                                        value:
                                          e.target.value === ""
                                            ? null
                                            : def.type === "string"
                                              ? e.target.value
                                              : Number(e.target.value),
                                      })
                                    }
                                  />
                                )}
                              </label>
                              <label>
                                Ciclo, condiciones y contexto
                                <input
                                  maxLength={500}
                                  value={s.context}
                                  onChange={(e) => patch({ context: e.target.value })}
                                />
                              </label>
                              {scope(s.country, s.modelYear, (country, modelYear) =>
                                patch({ country: country as typeof s.country, modelYear }),
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setDoc({
                                    ...doc,
                                    specifications: doc.specifications.filter((_, j) => j !== i),
                                  })
                                }
                              >
                                Quitar dato {i + 1}
                              </button>
                            </fieldset>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setDoc({
                              ...doc,
                              specifications: [
                                ...doc.specifications,
                                {
                                  key: "powerKw",
                                  value: null,
                                  context: "",
                                  country: null,
                                  modelYear: null,
                                  evidence: null,
                                },
                              ],
                            })
                          }
                        >
                          Añadir especificación
                        </button>
                      </fieldset>
                      <fieldset>
                        <legend>Equipamiento documentado</legend>
                        {doc.equipment.map((item, i) => {
                          const patch = (v: Partial<typeof item>) =>
                            setDoc({
                              ...doc,
                              equipment: doc.equipment.map((x, j) =>
                                j === i ? { ...x, ...v, evidence } : x,
                              ),
                            });
                          return (
                            <fieldset key={i}>
                              <legend>Equipo {i + 1}</legend>
                              <label>
                                Nombre del equipo
                                <input
                                  required
                                  value={item.name}
                                  onChange={(e) => patch({ name: e.target.value })}
                                />
                              </label>
                              <label>
                                Condición del equipo
                                <select
                                  value={item.status}
                                  onChange={(e) =>
                                    patch({ status: e.target.value as typeof item.status })
                                  }
                                >
                                  <option value="unknown">No disponible</option>
                                  <option value="standard">De serie</option>
                                  <option value="optional">Opcional</option>
                                  <option value="not_available">No ofrecido según fuente</option>
                                </select>
                              </label>
                              <label>
                                Notas de equipamiento
                                <input
                                  value={item.notes}
                                  onChange={(e) => patch({ notes: e.target.value })}
                                />
                              </label>
                              {scope(item.country, item.modelYear, (country, modelYear) =>
                                patch({ country: country as typeof item.country, modelYear }),
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setDoc({
                                    ...doc,
                                    equipment: doc.equipment.filter((_, j) => j !== i),
                                  })
                                }
                              >
                                Quitar equipo {i + 1}
                              </button>
                            </fieldset>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setDoc({
                              ...doc,
                              equipment: [
                                ...doc.equipment,
                                {
                                  name: "",
                                  status: "unknown",
                                  notes: "",
                                  country: null,
                                  modelYear: null,
                                  evidence: null,
                                },
                              ],
                            })
                          }
                        >
                          Añadir equipo
                        </button>
                      </fieldset>
                      <fieldset>
                        <legend>Precios documentados</legend>
                        <p>
                          Importe en unidades menores: MXN/USD/COP usan centavos; CLP no usa
                          decimales. Dejar vacío significa no disponible. Cero requiere evidencia
                          explícita. Sin fecha final no se afirma vigencia.
                        </p>
                        {doc.prices.map((p, i) => {
                          const patch = (v: Partial<typeof p>) =>
                            setDoc({
                              ...doc,
                              prices: doc.prices.map((x, j) =>
                                j === i ? { ...x, ...v, evidence } : x,
                              ),
                            });
                          return (
                            <fieldset key={i}>
                              <legend>Precio {i + 1}</legend>
                              <label>
                                País del precio
                                <select
                                  value={p.country}
                                  onChange={(e) =>
                                    patch({ country: e.target.value as typeof p.country })
                                  }
                                >
                                  {countries.map((c) => (
                                    <option key={c}>{c}</option>
                                  ))}
                                </select>
                              </label>
                              <label>
                                Moneda
                                <select
                                  value={p.currency}
                                  onChange={(e) =>
                                    patch({
                                      currency: e.target.value as typeof p.currency,
                                      amountMinor: null,
                                    })
                                  }
                                >
                                  {currencies.map((c) => (
                                    <option key={c}>{c}</option>
                                  ))}
                                </select>
                              </label>
                              <label>
                                Importe en unidades menores
                                <input
                                  type="number"
                                  min={0}
                                  max={1e12}
                                  step={1}
                                  value={p.amountMinor ?? ""}
                                  onChange={(e) =>
                                    patch({
                                      amountMinor:
                                        e.target.value === "" ? null : Number(e.target.value),
                                    })
                                  }
                                />
                              </label>
                              <label>
                                Año modelo del precio
                                <input
                                  type="number"
                                  min={1886}
                                  max={2100}
                                  value={p.modelYear ?? ""}
                                  onChange={(e) =>
                                    patch({
                                      modelYear: e.target.value ? Number(e.target.value) : null,
                                    })
                                  }
                                />
                              </label>
                              <label>
                                Válido desde (fecha UTC)
                                <input
                                  type="date"
                                  required
                                  value={p.validFrom}
                                  onChange={(e) => patch({ validFrom: e.target.value })}
                                />
                              </label>
                              <label>
                                Válido hasta (fecha UTC)
                                <input
                                  type="date"
                                  value={p.validUntil ?? ""}
                                  onChange={(e) => patch({ validUntil: e.target.value || null })}
                                />
                              </label>
                              <label>
                                Condiciones del precio
                                <input
                                  required
                                  value={p.conditions}
                                  onChange={(e) => patch({ conditions: e.target.value })}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setDoc({ ...doc, prices: doc.prices.filter((_, j) => j !== i) })
                                }
                              >
                                Quitar precio {i + 1}
                              </button>
                            </fieldset>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setDoc({
                              ...doc,
                              prices: [
                                ...doc.prices,
                                {
                                  country: "MX",
                                  currency: "MXN",
                                  amountMinor: null,
                                  modelYear: null,
                                  validFrom: "",
                                  validUntil: null,
                                  conditions: "",
                                  evidence: null,
                                },
                              ],
                            })
                          }
                        >
                          Añadir precio sin importe
                        </button>
                      </fieldset>
                    </>
                  )}
                  <fieldset>
                    <legend>Galería autorizada</legend>
                    {doc.gallery.map((g, i) => (
                      <fieldset key={i}>
                        <legend>Imagen {i + 1}</legend>
                        <label>
                          Medio registrado
                          <select
                            value={g.mediaId}
                            onChange={(e) =>
                              setDoc({
                                ...doc,
                                gallery: doc.gallery.map((x, j) =>
                                  j === i ? { ...x, mediaId: e.target.value, evidence } : x,
                                ),
                              })
                            }
                          >
                            <option value="">Seleccionar imagen</option>
                            {refs.media
                              .filter((m) => m.mime_type.startsWith("image/"))
                              .map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.alt}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Pie de imagen
                          <input
                            value={g.caption}
                            onChange={(e) =>
                              setDoc({
                                ...doc,
                                gallery: doc.gallery.map((x, j) =>
                                  j === i ? { ...x, caption: e.target.value } : x,
                                ),
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDoc({ ...doc, gallery: doc.gallery.filter((_, j) => j !== i) })
                          }
                        >
                          Quitar imagen {i + 1}
                        </button>
                      </fieldset>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setDoc({
                          ...doc,
                          gallery: [...doc.gallery, { mediaId: "", caption: "", evidence }],
                        })
                      }
                    >
                      Añadir imagen autorizada
                    </button>
                  </fieldset>
                  <SeoFields
                    value={doc.seo}
                    images={doc.gallery.map((g) => ({
                      id: g.mediaId,
                      label: refs.media.find((m) => m.id === g.mediaId)?.alt ?? "Medio registrado",
                    }))}
                    onChange={(seo) => setDoc({ ...doc, seo })}
                  />
                  <label>
                    Motivo editorial del cambio
                    <input
                      required
                      minLength={10}
                      maxLength={1000}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <button type="submit">Guardar revisión de vehículo</button>
                </fieldset>
              </form>
              {detail && unsaved && <p>Guarda los cambios antes de revisar o retirar la ficha.</p>}
              {detail && reviewer && (
                <div className="cms-toolbar">
                  <button
                    disabled={busy || unsaved || reason.trim().length < 10}
                    onClick={() => review("publish")}
                  >
                    Verificar y publicar ficha
                  </button>
                  <button
                    disabled={busy || unsaved || reason.trim().length < 10}
                    onClick={() => review("reject")}
                  >
                    Rechazar revisión
                  </button>
                  <button
                    disabled={
                      busy || unsaved || reason.trim().length < 10 || !detail.published_revision_id
                    }
                    onClick={() => review("withdraw")}
                  >
                    Retirar ficha pública
                  </button>
                  <a href={vehicleUrl(detail.id)}>Consultar ficha pública</a>
                </div>
              )}
              {detail && (
                <details>
                  <summary>Historial de datos y revisiones</summary>
                  {detail.revisions.map((r) => (
                    <article key={r.id}>
                      <h3>Versión {r.version}</h3>
                      <p>{r.change_summary}</p>
                      <pre className="vehicle-history">{JSON.stringify(r.document, null, 2)}</pre>
                    </article>
                  ))}
                  <h3>Decisiones editoriales</h3>
                  {detail.reviews.map((r) => (
                    <p key={r.id}>
                      {r.reviewer} · {r.decision} · {r.reason}
                    </p>
                  ))}
                </details>
              )}
              <button disabled={busy} onClick={() => setEditing(false)}>
                Volver al catálogo
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
