import { AffiliateEditor } from "./affiliate-editor";
import { SeoFields } from "./seo-fields";
import { useEffect, useState } from "react";
import {
  type Actor,
  type ArticleDetail,
  type ArticleDocument,
  type ArticleState,
  type References,
  isReviewer,
  stateLabels,
  auditLabels,
  articleFormats,
  formatLabels,
  type ArticleFormat,
} from "@/features/cms/model";
import { cmsApi } from "./cms-api";
import { ArticlePreview, StructuredEditor } from "./structured-editor";
import { QualityPanel } from "./quality-panel";

export function ArticleEditor({
  actor,
  article,
  refs,
  onSaved,
  onClose,
}: {
  actor: Actor;
  article: ArticleDetail | null;
  refs: References;
  onSaved: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [doc, setDoc] = useState<ArticleDocument>(
    article?.revision.document ?? {
      title: "",
      slug: "",
      excerpt: "",
      authorId: refs.authors.find((a) => a.user_id === actor.id)?.id ?? "",
      categoryId: refs.terms.find((t) => t.kind === "category")?.id ?? "",
      tagIds: [],
      sourceIds: [],
      blocks: [],
    },
  );
  const [vehicleOptions, setVehicleOptions] = useState<{ id: string; name: string }[]>([]);
  const [vehicleError, setVehicleError] = useState("");
  useEffect(() => {
    let live = true;
    void cmsApi<{ parents: { id: string; name: string }[] }>("/vehicles")
      .then((data) => {
        if (live) setVehicleOptions(data.parents ?? []);
      })
      .catch(() => {
        if (live)
          setVehicleError(
            "No se pudo consultar el catálogo; se conservan los vínculos existentes.",
          );
      });
    return () => {
      live = false;
    };
  }, []);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [historical, setHistorical] = useState<ArticleDocument | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const editable =
    !article ||
    (article.state !== "archived" && (isReviewer(actor.role) || article.state === "draft"));
  const change = (patch: Partial<ArticleDocument>) => {
    setDoc({ ...doc, ...patch });
    setDirty(true);
    setMessage("");
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      const document = {
        ...doc,
        ...(doc.keyPoints
          ? { keyPoints: doc.keyPoints.map((point) => point.trim()).filter(Boolean) }
          : {}),
      };
      if (article) {
        await cmsApi(`/articles/${article.id}`, { version: article.lock_version, document });
        setDirty(false);
        await onSaved(article.id);
      } else {
        const result = await cmsApi<{ id: string }>("/articles", document);
        setDirty(false);
        await onSaved(result.id);
      }
    });
  const transition = (state: ArticleState) =>
    run(async () => {
      if (!article) return;
      await cmsApi(`/articles/${article.id}/state`, {
        version: article.lock_version,
        state,
        ...(state === "scheduled" ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
      });
      await onSaved(article.id);
    });
  const close = () => {
    if (!dirty || window.confirm("Hay cambios sin guardar. ¿Quieres salir del editor?")) onClose();
  };
  const toggle = (field: "tagIds" | "sourceIds", id: string) =>
    change({
      [field]: doc[field].includes(id)
        ? doc[field].filter((value) => value !== id)
        : [...doc[field], id],
    });
  const state = article?.state ?? "draft";
  return (
    <section aria-labelledby="cms-editor-title">
      <div className="cms-title-row">
        <div>
          <span className="cms-kicker">
            {article ? `VERSIÓN ${article.revision.version}` : "NUEVO ARTÍCULO"}
          </span>
          <h2 id="cms-editor-title">{article ? "Editar artículo" : "Crear borrador"}</h2>
          <span className="cms-badge">{stateLabels[state]}</span>
          {article?.published_revision_id && state !== "published" && (
            <p className="cms-help">
              La versión publicada anterior se conserva hasta publicar una nueva revisión o
              archivar.
            </p>
          )}
        </div>
        <button type="button" onClick={close}>
          Volver al listado
        </button>
      </div>
      {message && (
        <p role="alert" className="cms-error">
          {message}
        </p>
      )}
      <div className="cms-toolbar">
        <button disabled={busy || !editable} onClick={save}>
          {busy ? "Procesando…" : article ? "Guardar nueva versión" : "Guardar borrador"}
        </button>
        <button type="button" onClick={() => setPreview(!preview)}>
          {preview ? "Volver al editor" : "Previsualizar"}
        </button>
        {dirty && <span role="status">Cambios sin guardar</span>}
      </div>
      {preview ? (
        <ArticlePreview document={doc} refs={refs} />
      ) : (
        <fieldset disabled={busy || !editable} className="cms-document">
          <legend>Datos del artículo</legend>
          <label>
            Plantilla
            <select
              value={doc.format ?? "noticia"}
              onChange={(event) => {
                const format = event.target.value as ArticleFormat;
                const next = { ...doc, format };
                if (format !== "patrocinado") delete next.sponsor;
                setDoc(next);
                setDirty(true);
              }}
            >
              {articleFormats.map((format) => (
                <option key={format} value={format}>
                  {formatLabels[format]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Imagen de portada
            <select
              value={doc.coverMediaId ?? ""}
              onChange={(event) => {
                const next = { ...doc };
                if (event.target.value) next.coverMediaId = event.target.value;
                else delete next.coverMediaId;
                setDoc(next);
                setDirty(true);
              }}
            >
              <option value="">Sin imagen de portada</option>
              {refs.media
                .filter((media) => media.mime_type.startsWith("image/"))
                .map((media) => (
                  <option key={media.id} value={media.id}>
                    {media.alt}
                  </option>
                ))}
            </select>
          </label>
          {doc.format === "analisis" && (
            <label>
              Puntos clave (uno por línea)
              <textarea
                value={(doc.keyPoints ?? []).join("\n")}
                onChange={(event) =>
                  change({
                    keyPoints: event.target.value.split("\n"),
                  })
                }
              />
            </label>
          )}
          {doc.format === "patrocinado" && (
            <fieldset>
              <legend>Transparencia publicitaria</legend>
              <label>
                Nombre del patrocinador
                <input
                  value={doc.sponsor?.name ?? ""}
                  maxLength={120}
                  onChange={(event) =>
                    change({ sponsor: { ...doc.sponsor, name: event.target.value } })
                  }
                />
              </label>
              <label>
                URL HTTPS del patrocinador (opcional)
                <input
                  type="url"
                  value={doc.sponsor?.url ?? ""}
                  onChange={(event) =>
                    change({
                      sponsor: {
                        name: doc.sponsor?.name ?? "",
                        ...(event.target.value ? { url: event.target.value } : {}),
                      },
                    })
                  }
                />
              </label>
              <p className="cms-help">
                La plantilla mostrará siempre el aviso Contenido patrocinado.
              </p>
            </fieldset>
          )}

          <label>
            Título
            <input
              maxLength={180}
              value={doc.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            Slug
            <input
              value={doc.slug}
              placeholder="titulo-del-articulo"
              onChange={(e) => change({ slug: e.target.value })}
            />
          </label>
          <label>
            Resumen
            <textarea
              maxLength={350}
              value={doc.excerpt}
              onChange={(e) => change({ excerpt: e.target.value })}
            />
          </label>
          <div className="cms-grid">
            <label>
              Autor
              <select value={doc.authorId} onChange={(e) => change({ authorId: e.target.value })}>
                <option value="">Seleccionar autor</option>
                {refs.authors
                  .filter((a) => isReviewer(actor.role) || a.user_id === actor.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Categoría
              <select
                value={doc.categoryId}
                onChange={(e) => change({ categoryId: e.target.value })}
              >
                {refs.terms
                  .filter((t) => t.kind === "category")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <fieldset>
            <legend>Etiquetas</legend>
            {!refs.terms.some((t) => t.kind === "tag") && (
              <p className="cms-help">Todavía no hay etiquetas registradas.</p>
            )}
            {refs.terms
              .filter((t) => t.kind === "tag")
              .map((t) => (
                <label className="cms-check" key={t.id}>
                  <input
                    type="checkbox"
                    checked={doc.tagIds.includes(t.id)}
                    onChange={() => toggle("tagIds", t.id)}
                  />
                  {t.name}
                </label>
              ))}
          </fieldset>
          <fieldset>
            <legend>Vehículos relacionados</legend>
            <p>
              Vínculos editoriales explícitos. Solo las fichas verificadas publicadas aparecerán en
              la noticia.
            </p>
            {vehicleError && <p>{vehicleError}</p>}
            {vehicleOptions.map((v) => (
              <label key={v.id}>
                <input
                  type="checkbox"
                  checked={doc.vehicleIds?.includes(v.id) ?? false}
                  onChange={(e) =>
                    change({
                      vehicleIds: e.target.checked
                        ? [...(doc.vehicleIds ?? []), v.id]
                        : (doc.vehicleIds ?? []).filter((id) => id !== v.id),
                    })
                  }
                />
                {v.name}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Fuentes</legend>
            <p className="cms-help">
              Para aprobar se requiere contenido, resumen y fuentes verificadas por un revisor.
            </p>
            {!refs.sources.length && (
              <p>No hay fuentes registradas. Añádelas en Fuentes y medios.</p>
            )}
            {refs.sources.map((source) => (
              <label className="cms-check" key={source.id}>
                <input
                  type="checkbox"
                  checked={doc.sourceIds.includes(source.id)}
                  onChange={() => toggle("sourceIds", source.id)}
                />
                {source.title} · {source.verified ? "Verificada" : "Pendiente de verificación"}
              </label>
            ))}
          </fieldset>
          <SeoFields
            value={doc.seo}
            images={refs.media
              .filter((m) => m.mime_type.startsWith("image/"))
              .map((m) => ({ id: m.id, label: m.alt }))}
            onChange={(seo) => change({ seo })}
          />
          <label>
            Nota de actualización para lectores
            <textarea
              maxLength={600}
              value={doc.updateNote ?? ""}
              onChange={(e) => change({ updateNote: e.target.value })}
            />
          </label>
          {(doc.format === "ranking" || doc.blocks.some((b) => b.type === "ranking")) && (
            <fieldset>
              <legend>Metodología del ranking</legend>
              <p>
                Obligatoria para aprobar o publicar. Relaciona las fuentes verificadas de la
                publicación; no presentes encuestas voluntarias como evaluación representativa.
              </p>
              {(["criteria", "scope", "asOf", "limitations"] as const).map((key) => (
                <label key={key}>
                  {
                    {
                      criteria: "Criterios y ponderación o regla de orden",
                      scope: "Alcance y vehículos evaluados",
                      asOf: "Fecha de evaluación",
                      limitations: "Limitaciones y datos faltantes",
                    }[key]
                  }
                  <input
                    type={key === "asOf" ? "date" : "text"}
                    value={doc.rankingMethodology?.[key] ?? ""}
                    maxLength={key === "criteria" ? 1500 : 1000}
                    onChange={(e) =>
                      setDoc({
                        ...doc,
                        rankingMethodology: {
                          criteria: "",
                          scope: "",
                          asOf: "",
                          limitations: "",
                          ...doc.rankingMethodology,
                          [key]: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </fieldset>
          )}
          <AffiliateEditor doc={doc} onChange={change} />
          <StructuredEditor
            blocks={doc.blocks}
            media={refs.media}
            onChange={(blocks) => change({ blocks })}
            disabled={busy || !editable}
          />
        </fieldset>
      )}
      {article && (
        <QualityPanel
          article={article}
          actor={actor}
          disabled={dirty || busy}
          onChanged={() => onSaved(article.id)}
        />
      )}
      {article && (
        <section className="cms-panel" aria-labelledby="workflow-title">
          <h3 id="workflow-title">Flujo editorial</h3>
          <p className="cms-help">
            Guarda los cambios antes de cambiar de estado. La aprobación requiere una persona
            distinta a la que guardó la revisión.
          </p>
          <fieldset disabled={busy || dirty} className="cms-toolbar">
            <legend>Acciones disponibles</legend>
            {state === "draft" && (
              <button onClick={() => transition("requires_verification")}>
                Enviar a verificación
              </button>
            )}
            {state === "requires_verification" && (
              <>
                <button onClick={() => transition("draft")}>Devolver a borrador</button>
                {isReviewer(actor.role) && (
                  <button onClick={() => transition("approved")}>Aprobar revisión</button>
                )}
              </>
            )}
            {state === "approved" && isReviewer(actor.role) && (
              <>
                <button onClick={() => transition("published")}>Publicar revisión aprobada</button>
                <label>
                  Fecha y hora local
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                  />
                </label>
                <button disabled={!scheduledAt} onClick={() => transition("scheduled")}>
                  Programar
                </button>
              </>
            )}
            {state === "scheduled" && (
              <p>
                Programado:{" "}
                {article.scheduled_at ? new Date(article.scheduled_at).toLocaleString("es") : ""}.
                Requiere ejecutar el procesador de publicaciones.
              </p>
            )}
            {isReviewer(actor.role) && !["draft", "requires_verification"].includes(state) && (
              <button onClick={() => transition("draft")}>
                {state === "archived"
                  ? "Restaurar como borrador"
                  : "Crear nueva edición en borrador"}
              </button>
            )}
            {isReviewer(actor.role) && state !== "archived" && (
              <button
                onClick={() => {
                  if (window.confirm("¿Archivar y retirar la versión publicada de este artículo?"))
                    void transition("archived");
                }}
              >
                Archivar
              </button>
            )}
          </fieldset>
        </section>
      )}
      {article && (
        <section className="cms-panel">
          <h3>Historial de versiones</h3>
          <p>Las revisiones y los eventos se conservan y no se sobrescriben.</p>
          <ol>
            {article.history.map((revision) => (
              <li key={revision.id}>
                <button
                  type="button"
                  onClick={() =>
                    setHistorical(historical === revision.document ? null : revision.document)
                  }
                >
                  Ver versión {revision.version}
                </button>{" "}
                · {new Date(revision.created_at).toLocaleString("es")}
                {revision.id === article.published_revision_id ? " · Versión publicada" : ""}
              </li>
            ))}
          </ol>
          {historical && <ArticlePreview document={historical} refs={refs} />}
          <h3>Auditoría</h3>
          <ul>
            {article.audit.map((event) => (
              <li key={event.id}>
                {new Date(event.occurred_at).toLocaleString("es")} · {event.actor_name} ·{" "}
                {auditLabels[event.action] ?? "Cambio editorial"}
                {typeof event.details["reason"] === "string" ? ` · ${event.details["reason"]}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
