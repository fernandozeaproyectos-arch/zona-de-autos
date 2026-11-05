import { useEffect, useState, type FormEvent } from "react";
import { cmsApi } from "./cms-api";
import type { EventBoard, BoardEvent } from "../../features/events/service.server";
import type { Policy, Decision, Score } from "../../features/events/engine";
const labels = { prioritized: "Priorizada", review: "Revisar", discarded: "Descartada" };
const relationLabels: Record<string, string> = {
  new: "Nuevo acontecimiento",
  related: "Coincidencia semántica",
  republication: "Republicación",
  update: "Actualización detectada",
  manual: "Agrupación manual",
};
const weights: Record<keyof Policy["weights"], string> = {
  mexico: "México",
  novelty: "Novedad",
  impact: "Impacto",
  reliability: "Confiabilidad",
  diversity: "Diversidad",
};
const groupReasons: Record<string, string> = {
  new_event: "Primer elemento de un acontecimiento.",
  no_compatible_event: "No hubo coincidencias que cumplieran los controles; se conserva separado.",
  manual_group_preserved: "Se conserva la corrección editorial protegida.",
  manual_correction: "Movimiento realizado por el equipo editorial.",
  canonical_url: "La identidad canónica ya estaba registrada.",
  semantic_entities_date_facts:
    "Coinciden conceptos del título, entidades y fechas, con señales específicas de modelo o datos coincidentes.",
  same_title_later_date:
    "Mismo título y señales específicas fuera de la ventana normal: posible republicación.",
};
function PolicyForm({ board, onSaved }: { board: EventBoard; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(board.policy.settings),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await cmsApi("/events/policy", { version: board.policy.id, settings: value, reason });
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details>
      <summary>Configurar puntuaciones y agrupación</summary>
      <form onSubmit={submit} className="cms-panel">
        {error && <p role="alert">{error}</p>}
        <fieldset disabled={busy}>
          <legend>Política {board.policy.id}: pesos que suman 100</legend>
          <div className="cms-grid">
            {(Object.keys(weights) as (keyof Policy["weights"])[]).map((k) => (
              <label key={k}>
                Peso {weights[k]}
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={value.weights[k]}
                  onChange={(e) =>
                    setValue({
                      ...value,
                      weights: { ...value.weights, [k]: Number(e.target.value) },
                    })
                  }
                />
              </label>
            ))}
          </div>
          <div className="cms-grid">
            {(
              [
                {
                  key: "similarityThreshold",
                  label: "Umbral de similitud",
                  min: 0.6,
                  max: 0.98,
                  step: 0.01,
                },
                { key: "windowHours", label: "Ventana en horas", min: 1, max: 168, step: 1 },
                {
                  key: "republicationDays",
                  label: "Ventana de republicación en días",
                  min: 1,
                  max: 90,
                  step: 1,
                },
                { key: "prioritizeAt", label: "Priorizar desde", min: 1, max: 100, step: 1 },
                { key: "discardBelow", label: "Descartar por debajo de", min: 0, max: 99, step: 1 },
              ] as const
            ).map((f) => (
              <label key={f.key}>
                {f.label}
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  required
                  value={value[f.key]}
                  onChange={(e) => setValue({ ...value, [f.key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <label>
            Motivo de la política
            <input
              required
              minLength={5}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button>Guardar política</button>
        </fieldset>
        <p>Recalcular después de guardar. Los cambios anteriores permanecen auditados.</p>
      </form>
    </details>
  );
}
function EventCard({
  event,
  board,
  onSaved,
}: {
  event: BoardEvent;
  board: EventBoard;
  onSaved: () => Promise<void>;
}) {
  const [reason, setReason] = useState(""),
    [target, setTarget] = useState(""),
    [decision, setDecision] = useState<Decision | "auto">(event.manualDecision ?? "auto"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [history, setHistory] = useState<
      | {
          id: string;
          result: Score;
          policy_id: string;
          settings: Policy;
          evaluated_at: string;
          algorithm: string;
        }[]
      | null
    >(null);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación fallida.");
    } finally {
      setBusy(false);
    }
  };
  const move = (itemId: string) =>
    act(async () => {
      const to = board.events.find((e) => e.id === target);
      await cmsApi("/events/correct", {
        eventId: event.id,
        version: event.version,
        itemId,
        targetEventId: target || null,
        targetVersion: to?.version ?? null,
        reason,
      });
    });
  return (
    <li className="cms-panel rss-normalization">
      <h3>{event.title}</h3>
      <p>
        <strong>{labels[event.decision]}</strong> · {event.score?.total ?? "—"}/100 ·{" "}
        {event.members.length} elementos ·{" "}
        {new Set(event.members.flatMap((m) => m.item.sources.map((s) => s.feedId))).size} feeds
      </p>
      <p>ID: {event.id}</p>
      {event.stale && (
        <p role="status">
          Puntuación desactualizada: recalcular. La decisión automática queda en revisión.
        </p>
      )}
      {event.manualDecision && <p>Decisión manual: {event.manualReason}</p>}
      {error && <p role="alert">{error}</p>}
      {event.score && (
        <details>
          <summary>Por qué se priorizó o descartó</summary>
          <p>Evaluado: {event.scoredAt ?? "desconocido"}.</p>
          <ul>
            {(Object.keys(weights) as (keyof Policy["weights"])[]).map((k) => (
              <li key={k}>
                {weights[k]}: {event.score!.components[k]}/100
              </li>
            ))}
            {event.score.explanations.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p>
            Hosts distintos: {event.score.basis.independentHosts}. Un host distinto no garantiza
            independencia editorial.
          </p>
        </details>
      )}
      <ul className="cms-records">
        {event.members.map((m) => (
          <li key={m.item.id}>
            <h4>{m.item.sources[0]!.title}</h4>
            <p>
              {relationLabels[m.relation] ?? m.relation}
              {m.locked ? " · Corrección protegida" : ""}.{" "}
              {m.item.sources.length > 1 ? "URL canónica repetida entre feeds." : ""}
            </p>
            <details>
              <summary>Evidencia de agrupación</summary>
              <p>
                {groupReasons[String(m.evidence["reason"])] ?? "Revisar señales de coincidencia."}
              </p>
              {m.evidence["contentChanged"] === true && (
                <p>
                  Los metadatos de esta identidad canónica cambiaron desde el análisis anterior.
                </p>
              )}
              <pre className="event-evidence">{JSON.stringify(m.evidence, null, 2)}</pre>
            </details>
            <ul>
              {m.item.sources.map((s) => (
                <li key={s.feedId}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.medium}
                  </a>{" "}
                  · {s.publishedAt ?? "Fecha desconocida"}
                  <p className="rss-url">{s.feedUrl}</p>
                </li>
              ))}
            </ul>
            <button
              disabled={busy || reason.trim().length < 5}
              onClick={() => void move(m.item.id)}
            >
              Mover este elemento
            </button>
          </li>
        ))}
      </ul>
      <fieldset disabled={busy}>
        <legend>Corrección editorial</legend>
        <label>
          Motivo editorial
          <input
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label>
          Destino del elemento
          <select
            aria-label="Destino del elemento"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Nuevo acontecimiento (separar)</option>
            {board.events
              .filter((e) => e.id !== event.id)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} · {e.id.slice(0, 8)}
                </option>
              ))}
          </select>
        </label>
        <p>
          Mover afecta a todas las fuentes de esa identidad canónica. Los dos grupos quedan
          protegidos frente al reagrupado automático.
        </p>
        <label>
          Decisión editorial
          <select
            aria-label="Decisión editorial"
            value={decision}
            onChange={(e) => setDecision(e.target.value as Decision | "auto")}
          >
            <option value="auto">Automática</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={reason.trim().length < 5}
          onClick={() =>
            void act(() =>
              cmsApi("/events/decision", {
                eventId: event.id,
                version: event.version,
                decision: decision === "auto" ? null : decision,
                reason,
              }),
            )
          }
        >
          Guardar decisión
        </button>
        <button
          onClick={() =>
            void act(async () => setHistory(await cmsApi(`/events/${event.id}/history`)))
          }
        >
          Ver historial de puntuaciones
        </button>
      </fieldset>
      {history && (
        <details open>
          <summary>Últimas 50 puntuaciones auditadas</summary>
          <ul>
            {history.map((h) => (
              <li key={h.id}>
                {h.evaluated_at} · {h.result.total}/100 · Política {h.policy_id} · {h.algorithm}
                <pre className="event-evidence">
                  {JSON.stringify(
                    {
                      componentes: h.result.components,
                      pesos: h.settings.weights,
                      base: h.result.basis,
                    },
                    null,
                    2,
                  )}
                </pre>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
export function EventManager() {
  const [board, setBoard] = useState<EventBoard | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      setBoard(await cmsApi<EventBoard>("/events"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar.");
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const analyze = async () => {
    setBusy(true);
    setNotice("");
    try {
      const r = await cmsApi<{ events: number; selected: number }>("/events/analyze", {});
      await load();
      setNotice(`Análisis completado: ${r.events} acontecimientos, ${r.selected} elementos.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Análisis fallido.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section>
      <h2>Acontecimientos y prioridades</h2>
      <p>
        Agrupación local con conceptos bilingües, marcas/modelos, fechas y datos normalizados. No
        hay embeddings externos ni publicación automática. Las puntuaciones son señales editoriales,
        no verificaciones de hechos.
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className="cms-toolbar">
        <button disabled={busy} onClick={() => void analyze()}>
          {busy ? "Analizando…" : "Analizar y puntuar"}
        </button>
        <button disabled={busy} onClick={() => void load()}>
          Actualizar acontecimientos
        </button>
      </div>
      {board && (
        <>
          <p>
            {board.selectedCount} de {board.eligibleCount} elementos autorizados en el conjunto de
            análisis.{" "}
            {board.truncated ? "Límite de 500 alcanzado; cobertura parcial explícita." : ""}
          </p>
          <PolicyForm key={board.policy.id} board={board} onSaved={load} />
          {!board.events.length && (
            <p>
              No hay acontecimientos agrupados. Importa fuentes autorizadas y ejecuta el análisis.
            </p>
          )}
          <ul className="cms-records">
            {board.events.map((event) => (
              <EventCard
                key={`${event.id}:${event.version}`}
                event={event}
                board={board}
                onSaved={load}
              />
            ))}
          </ul>
          <p>
            El historial conserva {board.history.length} ejecuciones recientes en esta vista; las
            puntuaciones anteriores se conservan en base de datos.
          </p>
        </>
      )}
    </section>
  );
}
