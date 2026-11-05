import { useEffect, useState } from "react";
import { cmsApi } from "./cms-api";
import { eventLabels, type InsightEvent } from "@/features/business/model";
import type { board } from "@/features/business/service.server";
type Board = Awaited<ReturnType<typeof board>>;
export function BusinessPanel() {
  const [data, setData] = useState<Board | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [reason, setReason] = useState("");
  const load = async () => setData(await cmsApi<Board>("/business"));
  useEffect(() => {
    void cmsApi<Board>("/business")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
      setNotice("Cambio guardado con auditoría.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    }
  };
  return (
    <section>
      <h2>Monetización y analítica</h2>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <>
          <p>
            Medición propia consentida de los últimos 30 días. Incluye los eventos consentidos
            conservados; no representa todo el tráfico ni personas únicas. Horarios agrupados por
            UTC. Ingresos: no disponibles; no hay proveedor de pagos conectado.
          </p>
          <h3>Rendimiento de tráfico consentido</h3>
          {!data.daily.length ? (
            <p>Aún no hay eventos consentidos registrados.</p>
          ) : (
            <div
              className="cms-table-scroll"
              role="region"
              aria-label="Rendimiento por día"
              tabIndex={0}
            >
              <table>
                <caption>Eventos propios por día UTC</caption>
                <thead>
                  <tr>
                    <th scope="col">Día</th>
                    <th scope="col">Vistas</th>
                    <th scope="col">Interacciones</th>
                    <th scope="col">Sesiones con eventos</th>
                  </tr>
                </thead>
                <tbody>
                  {data.daily.map((d) => (
                    <tr key={d.day}>
                      <th scope="row">{d.day}</th>
                      <td>{d.views}</td>
                      <td>{d.interactions}</td>
                      <td>{d.sessions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Acciones registradas</h3>
          {!data.events.length ? (
            <p>No hay acciones medidas.</p>
          ) : (
            <ul>
              {data.events.map((r) => (
                <li key={`${r.event}:${r.page}`}>
                  {eventLabels[r.event as InsightEvent]} · {r.page}: {r.count}
                </li>
              ))}
            </ul>
          )}
          <p>
            Los eventos de envío son intentos de interacción, no ventas o conversiones verificadas.
            No se calculan ingresos, CTR, atribución ni Core Web Vitals sin evidencia
            correspondiente. No se comparte esta información con terceros.
          </p>
          {data.canManage && (
            <>
              <label>
                Motivo del cambio (mínimo 10 caracteres)
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={10}
                  maxLength={500}
                />
              </label>
              <form
                key={data.control.lock_version}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(() =>
                    cmsApi("/business", {
                      version: data.control.lock_version,
                      analyticsPaused: f.get("paused") === "on",
                      dailyLimit: Number(f.get("daily")),
                      commercialEnabled: f.get("enabled") === "on",
                      controllerName: String(f.get("controller")),
                      privacyContact: String(f.get("contact")),
                      commercialNotice: String(f.get("notice")),
                      retentionDays: Number(f.get("retention")),
                      reason,
                    }),
                  );
                }}
              >
                <h3>Privacidad y recepción comercial</h3>
                <label>
                  <input
                    type="checkbox"
                    name="paused"
                    defaultChecked={data.control.analytics_paused}
                  />
                  Pausar medición propia
                </label>
                <label>
                  Techo diario de solicitudes
                  <input
                    type="number"
                    name="daily"
                    min={10}
                    max={50000}
                    defaultValue={data.control.daily_limit}
                    required
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="enabled"
                    defaultChecked={data.control.commercial_enabled}
                  />
                  Habilitar consultas comerciales con aviso autorizado
                </label>
                <label>
                  Responsable del tratamiento
                  <input
                    name="controller"
                    maxLength={200}
                    defaultValue={data.control.controller_name}
                  />
                </label>
                <label>
                  Correo de privacidad
                  <input
                    name="contact"
                    type="email"
                    maxLength={254}
                    defaultValue={data.control.privacy_contact}
                  />
                </label>
                <label>
                  Aviso para consultas comerciales
                  <textarea
                    name="notice"
                    maxLength={3000}
                    defaultValue={data.control.commercial_notice}
                  />
                </label>
                <label>
                  Conservación de consultas (días)
                  <input
                    name="retention"
                    type="number"
                    min={1}
                    max={90}
                    defaultValue={data.control.retention_days}
                    required
                  />
                </label>
                <button>Guardar configuración comercial</button>
                <p>
                  Habilitar exige responsable/contacto/aviso. No activa newsletter, pagos o
                  cesiones. La pausa de Operación bloquea recepción; el borrado propio permanece
                  disponible.
                </p>
              </form>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    f = new FormData(form);
                  void run(async () => {
                    await cmsApi("/business/campaigns", {
                      slot: f.get("slot"),
                      sponsor: f.get("sponsor"),
                      title: f.get("title"),
                      body: f.get("body"),
                      url: f.get("url"),
                      startsAt: new Date(String(f.get("starts"))).toISOString(),
                      endsAt: new Date(String(f.get("ends"))).toISOString(),
                      authorized: f.get("authorized") === "on",
                    });
                    form.reset();
                  });
                }}
              >
                <h3>Campaña de texto en borrador</h3>
                <p>
                  Sin scripts, imágenes externas o proveedor de anuncios. Las fechas usan la zona
                  horaria del navegador. Publicar la campaña no altera notas, QA, rankings o
                  prioridades editoriales.
                </p>
                <label>
                  Ubicación
                  <select name="slot">
                    <option value="home-banner">Portada después del hero</option>
                    <option value="article-footer">Después del artículo</option>
                  </select>
                </label>
                <label>
                  Anunciante
                  <input name="sponsor" maxLength={100} required />
                </label>
                <label>
                  Título publicitario
                  <input name="title" maxLength={100} required />
                </label>
                <label>
                  Texto del anuncio
                  <textarea name="body" maxLength={160} />
                </label>
                <label>
                  Destino HTTPS
                  <input name="url" type="url" required maxLength={2048} />
                </label>
                <label>
                  Inicio de campaña
                  <input name="starts" type="datetime-local" required />
                </label>
                <label>
                  Fin de campaña
                  <input name="ends" type="datetime-local" required />
                </label>
                <label>
                  <input type="checkbox" name="authorized" required />
                  Confirmo acuerdo autorizado y destino correcto, sin datos personales en el enlace.
                </label>
                <button>Crear borrador publicitario</button>
              </form>
            </>
          )}
          <h3>Campañas</h3>
          {!data.campaigns.length ? (
            <p>No hay campañas registradas.</p>
          ) : (
            <ul>
              {data.campaigns.map((c) => (
                <li key={c.id}>
                  <strong>{c.title}</strong>
                  <p>
                    {c.sponsor} · {c.slot} · {c.state}
                  </p>
                  {data.canManage && c.state === "draft" && (
                    <button
                      type="button"
                      onClick={() =>
                        void run(() =>
                          cmsApi(`/business/campaigns/${c.id}`, { state: "active", reason }),
                        )
                      }
                    >
                      Activar campaña
                    </button>
                  )}
                  {data.canManage && c.state !== "closed" && (
                    <button
                      type="button"
                      onClick={() =>
                        void run(() =>
                          cmsApi(`/business/campaigns/${c.id}`, { state: "closed", reason }),
                        )
                      }
                    >
                      Cerrar campaña
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {data.canManage && (
            <>
              <h3>Consultas comerciales privadas</h3>
              {!data.leads.length ? (
                <p>No hay consultas comerciales vigentes.</p>
              ) : (
                <ul>
                  {data.leads.map((l) => (
                    <li key={l.id}>
                      <strong>{l.name}</strong>
                      <p>
                        {l.email} · {l.company}
                      </p>
                      <p>{l.message}</p>
                      <p>
                        Consentimiento:{" "}
                        {new Date(l.consented_at).toLocaleString("es-CO", {
                          timeZone: "America/Bogota",
                        })}
                        . Aviso {l.notice_version}. Vence{" "}
                        {new Date(l.expires_at).toLocaleDateString("es-CO", {
                          timeZone: "America/Bogota",
                        })}
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void run(() => cmsApi(`/business/leads/${l.id}/erase`, { reason }))
                        }
                      >
                        Eliminar consulta comercial
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p>
                Solo administración accede a contactos; no se relacionan con analítica ni se envían
                a CRM/correo externo. No incluyas datos de contactos en motivos de auditoría.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
