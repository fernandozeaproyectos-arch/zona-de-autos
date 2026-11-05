import { useEffect, useState, type FormEvent } from "react";
import type { Actor } from "@/features/cms/model";
import type { Settings } from "@/features/operations/policy";
import type { operationsDashboard } from "@/features/operations/service.server";
import { cmsApi } from "./cms-api";
type Dashboard = Awaited<ReturnType<typeof operationsDashboard>>;
const metricLabels: Record<string, string> = {
  active_feeds: "Feeds activos autorizados",
  detected: "Entradas detectadas",
  grouped: "Acontecimientos agrupados",
  discarded: "Acontecimientos descartados",
  drafts: "Borradores",
  requires_verification: "Requieren verificación",
  approved: "Aprobados",
  scheduled: "Programados",
  published: "Artículos con edición pública",
  published_today: "Ediciones publicadas hoy",
  rss_failures: "Trabajos RSS fallidos",
  publication_failures: "Publicaciones fallidas",
  worker_failures: "Ciclos fallidos",
  rss_latency_ms: "Lectura RSS media (ms)",
  rss_p95_ms: "Lectura RSS p95 (ms)",
  publication_delay_ms: "Demora programada media (ms)",
  ai_latency_ms: "Latencia IA registrada (ms)",
  ai_receipts: "Recibos IA registrados",
  ai_tokens: "Tokens IA registrados",
  ai_cost_today_micros: "Costo IA hoy (USD)",
  ai_reserved_micros: "Reservas IA activas (USD)",
  aiCostPerPublishedNoteMicros: "Costo IA registrado por edición de hoy (USD)",
  totalCostPerNote: "Costo total por nota",
  infrastructureCost: "Costo de infraestructura",
};
const money = (v: number) => (v / 1e6).toFixed(6);
const when = (v: string | Date, tz: string) => new Date(v).toLocaleString("es", { timeZone: tz });
export function OperationsPanel({ actor }: { actor: Actor }) {
  const [data, setData] = useState<Dashboard | null>(null),
    [settings, setSettings] = useState<Settings | null>(null),
    [paused, setPaused] = useState(false),
    [reason, setReason] = useState(""),
    [from, setFrom] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const admin = ["superadministrador", "administrador"].includes(actor.role);
  const load = async (day = "") => {
    const result = await cmsApi<Dashboard>(`/operations${day ? `?from=${day}` : ""}`);
    setData(result);
    setSettings(result.context.settings);
    setPaused(result.context.paused);
    setFrom(result.calendarFrom);
  };
  useEffect(() => {
    let live = true;
    void cmsApi<Dashboard>("/operations")
      .then((result) => {
        if (live) {
          setData(result);
          setSettings(result.context.settings);
          setPaused(result.context.paused);
          setFrom(result.calendarFrom);
        }
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : "No se pudo cargar la operación.");
      });
    return () => {
      live = false;
    };
  }, []);
  const act = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await load(from);
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void act(
      () => cmsApi("/operations", { version: data!.context.version, paused, settings, reason }),
      "Configuración guardada. La cola se conserva.",
    );
  };
  return (
    <section aria-labelledby="operations-title">
      <h2 id="operations-title">Operación y calendario</h2>
      <p>
        Capacidad piloto: 20–40 artículos diarios únicamente con hechos relevantes y calidad
        suficiente. No es una cuota; no se crean artículos para llenar el calendario.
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
      {!data || !settings ? (
        <p>Cargando datos operativos…</p>
      ) : (
        <>
          <p role="status">
            <strong>{data.context.paused ? "Pausa global activa" : "Motor habilitado"}</strong> ·{" "}
            {data.context.settings.timezone} · Medido:{" "}
            {when(data.asOf, data.context.settings.timezone)}
          </p>
          <p>
            IA: proveedor no configurado. Alertas disponibles en este panel; sin envío externo. Cron
            requiere un servicio externo configurado. Último ciclo:{" "}
            {data.workers[0]
              ? `${data.workers[0].state} · ${when(data.workers[0].started_at, data.context.settings.timezone)}`
              : "nunca ejecutado"}
            .
          </p>
          <div className="cms-toolbar">
            <button
              disabled={busy}
              onClick={() => void act(() => load(from), "Datos actualizados.")}
            >
              Actualizar métricas
            </button>
            {admin && (
              <button
                disabled={busy}
                onClick={() =>
                  void act(
                    () => cmsApi("/operations/refresh", {}),
                    "Alertas evaluadas con los datos actuales.",
                  )
                }
              >
                Evaluar alertas
              </button>
            )}
          </div>
          <dl className="ops-metrics">
            {Object.entries(data.metrics).map(([key, value]) => (
              <div key={key}>
                <dt>{metricLabels[key] ?? key}</dt>
                <dd>
                  {value === null
                    ? "No disponible"
                    : key.includes("micros") || key === "aiCostPerPublishedNoteMicros"
                      ? money(Number(value))
                      : Number.isInteger(value)
                        ? String(value)
                        : Number(value).toFixed(1)}
                </dd>
              </div>
            ))}
          </dl>
          <details>
            <summary>Cómo se calculan estas métricas</summary>
            <p>
              Los contadores acumulados provienen de PostgreSQL: feeds autorizados, entradas únicas,
              acontecimientos con miembros, decisiones vigentes y estados actuales del CMS.
              Publicadas hoy cuenta ediciones únicas registradas desde esta fase en la zona horaria
              configurada, incluidas actualizaciones. Los fallos son históricos por subsistema y no
              se suman. Latencia RSS incluye todos los intentos registrados; demora compara
              publicación efectiva con programación. IA solo suma recibos registrados: cero no
              demuestra ausencia de costos externos. Costo por edición usa consumo IA de hoy
              dividido entre ediciones de hoy; no es atribución individual. Infraestructura y costo
              total no están instrumentados.
            </p>
          </details>
          {admin && (
            <form onSubmit={save}>
              <fieldset disabled={busy}>
                <legend>Controles del motor</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={paused}
                    onChange={(e) => setPaused(e.target.checked)}
                  />{" "}
                  Pausa global
                </label>
                <p>
                  Impide nuevas lecturas y publicaciones. Las lecturas ya reservadas pueden terminar
                  y guardar sus resultados. Borradores y programaciones se conservan.
                </p>
                <label>
                  Zona horaria
                  <select
                    value={settings.timezone}
                    onChange={(e) =>
                      setSettings({ ...settings, timezone: e.target.value as Settings["timezone"] })
                    }
                  >
                    <option value="America/Bogota">America/Bogota</option>
                    <option value="America/Mexico_City">America/Mexico_City</option>
                  </select>
                </label>
                {(
                  [
                    {
                      key: "dailyPublicationLimit",
                      label: "Máximo de publicaciones diarias",
                      min: 0,
                      max: 200,
                    },
                    {
                      key: "publicationBatchSize",
                      label: "Publicaciones por ciclo",
                      min: 1,
                      max: 40,
                    },
                    { key: "dailyRssAttempts", label: "Intentos RSS diarios", min: 0, max: 100000 },
                    { key: "rssJobsPerTick", label: "Lecturas RSS por ciclo", min: 1, max: 20 },
                    {
                      key: "pollIntervalSeconds",
                      label: "Intervalo del proceso continuo (segundos)",
                      min: 60,
                      max: 3600,
                    },
                    {
                      key: "publicationMaxAttempts",
                      label: "Máximo de intentos por ejecución",
                      min: 1,
                      max: 5,
                    },
                    {
                      key: "feedErrorAlertAfter",
                      label: "Errores consecutivos para alertar",
                      min: 1,
                      max: 10,
                    },
                    {
                      key: "staleFeedHours",
                      label: "Horas sin lectura antes de alertar",
                      min: 1,
                      max: 168,
                    },
                  ] as const
                ).map((field) => (
                  <label key={field.key}>
                    {field.label}
                    <input
                      type="number"
                      required
                      min={field.min}
                      max={field.max}
                      value={settings[field.key]}
                      onChange={(e) =>
                        setSettings({ ...settings, [field.key]: Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
                <label>
                  Presupuesto IA diario (USD)
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="0.000001"
                    required
                    value={settings.dailyBudgetMicros / 1e6}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        dailyBudgetMicros: Math.round(Number(e.target.value) * 1e6),
                      })
                    }
                  />
                </label>
                <p>
                  Presupuesto cero bloquea nuevas reservas IA. No bloquea artículos aprobados sin
                  costo IA adicional.
                </p>
                <label>
                  Inicio del horario
                  <input
                    type="time"
                    required
                    value={settings.windowStart}
                    onChange={(e) => setSettings({ ...settings, windowStart: e.target.value })}
                  />
                </label>
                <label>
                  Fin del horario
                  <input
                    type="time"
                    required
                    value={settings.windowEnd}
                    onChange={(e) => setSettings({ ...settings, windowEnd: e.target.value })}
                  />
                </label>
                <p>
                  Inicio y fin iguales permiten todo el día. Los horarios que cruzan medianoche
                  pertenecen al día de inicio.
                </p>
                <fieldset>
                  <legend>Días habilitados</legend>
                  {["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map(
                    (label, i) => (
                      <label key={label}>
                        <input
                          type="checkbox"
                          checked={settings.weekdays.includes(i + 1)}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              weekdays: e.target.checked
                                ? [...settings.weekdays, i + 1]
                                : settings.weekdays.filter((d) => d !== i + 1),
                            })
                          }
                        />
                        {label}
                      </label>
                    ),
                  )}
                </fieldset>
                <label>
                  Motivo del cambio
                  <input
                    required
                    minLength={10}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button type="submit">Guardar controles</button>
              </fieldset>
            </form>
          )}
          <h3>Alertas</h3>
          {!data.alerts.length ? (
            <p>Sin alertas activas en la última evaluación.</p>
          ) : (
            <ul className="cms-records">
              {data.alerts.map((alert) => (
                <li key={alert.id}>
                  <div>
                    <strong>
                      {alert.severity} · {alert.state}
                    </strong>
                    <p>{alert.message}</p>
                    <small>
                      Última observación: {when(alert.last_seen_at, data.context.settings.timezone)}
                    </small>
                    {admin && alert.state === "open" && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = new FormData(e.currentTarget);
                          void act(
                            () =>
                              cmsApi(`/operations/alerts/${alert.id}`, {
                                version: alert.lock_version,
                                reason: String(form.get("reason")),
                              }),
                            "Alerta reconocida; la causa sigue visible hasta resolverse.",
                          );
                        }}
                      >
                        <label>
                          Motivo del reconocimiento
                          <input name="reason" required minLength={10} maxLength={1000} />
                        </label>
                        <button disabled={busy}>Reconocer alerta</button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h3>Calendario editorial · próximos 31 días</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => load(from), "Calendario actualizado.");
            }}
          >
            <label>
              Desde
              <input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <button disabled={busy}>Consultar calendario</button>
          </form>
          {!data.calendar.length ? (
            <p>No hay artículos programados en este intervalo.</p>
          ) : (
            <ul className="cms-records">
              {data.calendar.map((item) => (
                <li key={item.id}>
                  <div>
                    <h4>{item.title}</h4>
                    <p>{when(item.scheduled_at, data.context.settings.timezone)}</p>
                    {admin && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          void act(
                            () =>
                              cmsApi(`/operations/calendar/${item.id}`, {
                                version: item.lock_version,
                                scheduledAt: new Date(String(f.get("at"))).toISOString(),
                                reason: String(f.get("reason")),
                              }),
                            "Programación actualizada con aprobación vigente.",
                          );
                        }}
                      >
                        <label>
                          Nueva fecha con zona horaria (ISO 8601)
                          <input name="at" required placeholder="2026-11-05T15:00:00-05:00" />
                        </label>
                        <label>
                          Motivo de reprogramación
                          <input name="reason" required minLength={10} maxLength={1000} />
                        </label>
                        <button disabled={busy}>Reprogramar</button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p>
            Ediciones publicadas en el intervalo: {data.history.length} (máximo mostrado: 1000).
          </p>
          <h3>Cola de publicaciones · últimos 100 trabajos</h3>
          {!data.jobs.length ? (
            <p>Sin trabajos registrados.</p>
          ) : (
            <ul className="cms-records">
              {data.jobs.map((job) => (
                <li key={job.id}>
                  <div>
                    <h4>{job.title}</h4>
                    <p>
                      {job.state} · Intentos: {job.attempts} · {job.last_error ?? "Sin error"}
                    </p>
                    {(!job.actor_active ||
                      !["superadministrador", "administrador", "editor"].includes(
                        job.actor_role,
                      )) && <p>Bloqueado: la cuenta que programó no tiene permiso vigente.</p>}
                    {admin &&
                      job.state === "failed" &&
                      ["40001", "40P01", "57014"].includes(job.last_error) && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            void act(
                              () =>
                                cmsApi(`/operations/jobs/${job.id}`, {
                                  reason: String(f.get("reason")),
                                }),
                              "Reintento encolado; conserva los controles de calidad.",
                            );
                          }}
                        >
                          <label>
                            Motivo del reintento
                            <input name="reason" required minLength={10} maxLength={1000} />
                          </label>
                          <button disabled={busy}>Reintentar fallo transitorio</button>
                        </form>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
