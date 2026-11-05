import { useEffect, useState } from "react";
import { SiteShell } from "./site-shell";
import {
  choosePrivacy,
  preference,
  privacySignal,
  preferenceEvent,
  businessRequest,
} from "@/features/business/client";
import type { getCommercial } from "@/features/business/functions";
import "./business.css";
export function PrivacyPage() {
  const [ready, setReady] = useState(false),
    [status, setStatus] = useState("unset"),
    [signal, setSignal] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    const sync = () => {
      setStatus(preference());
      setSignal(privacySignal());
    };
    sync();
    setReady(true);
    window.addEventListener(preferenceEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(preferenceEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const choose = async (grant: boolean) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await choosePrivacy(grant);
      setNotice(
        grant
          ? "Medición propia activada durante 30 días. Puedes retirarla aquí."
          : "Medición desactivada. Se retiró la cookie y se borraron sus eventos de la base activa.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar tu elección.");
    } finally {
      setBusy(false);
      setStatus(preference());
    }
  };
  return (
    <SiteShell>
      <main id="contenido" className="site-container business-page" tabIndex={-1}>
        <h1>Privacidad y medición</h1>
        <p>
          La medición es opcional y está desactivada hasta que la aceptes. Puedes leer, usar
          herramientas y contactar con el medio sin aceptarla.
        </p>
        <h2>Tu elección</h2>
        <p>
          Estado:{" "}
          {signal
            ? "desactivada por señal de privacidad del navegador"
            : status === "granted"
              ? "medición consentida"
              : status === "denied"
                ? "medición rechazada"
                : "sin permiso de medición"}
          .
        </p>
        <div className="privacy-choices">
          <button
            type="button"
            disabled={!ready || busy || signal}
            onClick={() => void choose(true)}
          >
            Aceptar medición propia
          </button>
          <button type="button" disabled={!ready || busy} onClick={() => void choose(false)}>
            Rechazar y borrar medición
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        <h2>Qué se mide si aceptas</h2>
        <p>
          Vistas por tipo de página y acciones como usar herramientas, votar, guardar favoritos o
          pulsar un enlace publicitario. Los eventos indican interacciones o intentos, no aseguran
          una compra, un voto guardado ni una persona única.
        </p>
        <p>
          Se usa una cookie opcional de medición propia por 30 días. Guardamos solo el hash de su
          identificador, fecha de consentimiento, tipo de evento, categoría de página y hora del
          servidor. No guardamos IP, huella del dispositivo, títulos, búsquedas, preguntas,
          importes, destinos de enlaces, URL completa ni procedencia de navegación. No enviamos
          estos datos a proveedores externos.
        </p>
        <p>
          La política de conservación es de 30 días para eventos y dos días para contadores de
          límites. Retirar el permiso borra en ese momento la sesión y sus eventos de la base
          activa. Copias de seguridad y logs del hosting pueden tener plazos propios; estos deben
          definirse antes de operar en producción. Respetamos GPC y Do Not Track.
        </p>
        <h2>Permisos separados</h2>
        <p>
          La sesión de Comunidad, los favoritos locales, cargar un video externo y una consulta
          comercial tienen permisos separados. Ninguno activa marketing, newsletter o medición. Los
          videos solo contactan a su proveedor después del permiso de su reproductor.
        </p>
        <nav aria-label="Privacidad y actividad">
          <a href="/comunidad">Gestionar Comunidad y favoritos</a>
          <a href="/comercial">Contacto y condiciones comerciales</a>
        </nav>
      </main>
    </SiteShell>
  );
}
function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function CommercialPage({ data }: { data: Awaited<ReturnType<typeof getCommercial>> }) {
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [credentials, setCredentials] = useState<{ requestId: string; erasureToken: string } | null>(
      null,
    ),
    [received, setReceived] = useState(false);
  useEffect(() => setReady(true), []);
  const cfg = data.config;
  return (
    <SiteShell>
      <main id="contenido" className="site-container business-page" tabIndex={-1}>
        <h1>Información comercial</h1>
        <p>
          Publicidad, patrocinios y afiliación se identifican de forma visible. Un acuerdo comercial
          no concede aprobación editorial, una puntuación favorable ni publicación automática.
        </p>
        <p>
          Los espacios publicitarios están delimitados, sin ventanas emergentes, reproducción
          automática, anuncios que cubran contenido ni scripts de redes externas.
        </p>
        {data.error && <p role="alert">{data.error}</p>}
        {cfg?.enabled ? (
          <section>
            <h2>Consulta al equipo comercial</h2>
            <div className="business-notice">
              <p>
                Responsable: {cfg.controller}. Contacto de privacidad: {cfg.privacyContact}.
              </p>
              <p>{cfg.notice}</p>
              <p>
                Conservación de la consulta: hasta {cfg.retentionDays} días, salvo retirada
                anterior. No te suscribe al newsletter ni autoriza publicidad o cesión a terceros.
                El envío se guarda para revisión del equipo; no se envía un correo automático.
              </p>
            </div>
            {!received && (
              <form
                method="post"
                data-insight="commercial_submit"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    f = new FormData(form),
                    keys = credentials ?? {
                      requestId: crypto.randomUUID(),
                      erasureToken: randomToken(),
                    };
                  setCredentials(keys);
                  setError("");
                  setBusy(true);
                  try {
                    await businessRequest("/api/business/lead", {
                      ...keys,
                      name: f.get("name"),
                      email: f.get("email"),
                      company: f.get("company"),
                      message: f.get("message"),
                      consent: f.get("consent") === "on",
                      noticeVersion: cfg.version,
                    });
                    setReceived(true);
                    setNotice(
                      "Consulta recibida en el registro del medio. Conserva el identificador y el código para poder borrarla.",
                    );
                    form.reset();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "No se pudo confirmar el envío.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <fieldset disabled={!ready || busy}>
                  <legend>Datos de la consulta</legend>
                  <label>
                    Nombre
                    <input name="name" autoComplete="name" maxLength={100} required />
                  </label>
                  <label>
                    Correo de contacto
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </label>
                  <label>
                    Empresa (opcional)
                    <input name="company" autoComplete="organization" maxLength={120} />
                  </label>
                  <label>
                    Mensaje comercial
                    <textarea name="message" minLength={10} maxLength={1500} required />
                  </label>
                  <p>
                    No incluyas datos financieros, de salud, documentos de identidad ni información
                    sensible.
                  </p>
                  <label className="business-consent">
                    <input name="consent" type="checkbox" required />
                    Acepto que {cfg.controller} use estos datos solo para responder esta consulta
                    comercial conforme al aviso mostrado.
                  </label>
                  <button>Enviar consulta comercial</button>
                </fieldset>
              </form>
            )}
          </section>
        ) : (
          cfg && (
            <p className="business-notice">
              El formulario comercial aún no está habilitado. No recogemos contactos hasta
              configurar un responsable y un aviso de privacidad autorizado.
            </p>
          )
        )}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {received && credentials && (
          <section>
            <h2>Código de borrado de tu consulta</h2>
            <p>
              Identificador: <code>{credentials.requestId}</code>
            </p>
            <p>
              Código privado: <code>{credentials.erasureToken}</code>
            </p>
            <p>
              Guárdalos de forma segura. No se guardan en el navegador ni se envían a analítica.
            </p>
          </section>
        )}
        <section>
          <h2>Borrar una consulta comercial</h2>
          <p>
            Usa el identificador y el código privado recibidos al enviar. También puedes dirigirte
            al contacto de privacidad que figuraba en el aviso.
          </p>
          <form
            method="post"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setError("");
              setBusy(true);
              try {
                await businessRequest("/api/business/erase", {
                  requestId: f.get("requestId"),
                  erasureToken: f.get("erasureToken"),
                });
                setNotice(
                  "Solicitud de borrado procesada. Si el identificador y código coincidían, la consulta se eliminó de la base activa.",
                );
                setReceived(false);
                setCredentials(null);
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo procesar el borrado.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={!ready || busy}>
              <legend>Credenciales de borrado</legend>
              <label>
                Identificador de consulta
                <input
                  name="requestId"
                  defaultValue={credentials?.requestId ?? ""}
                  maxLength={36}
                  required
                  autoComplete="off"
                />
              </label>
              <label>
                Código privado de borrado
                <input
                  name="erasureToken"
                  defaultValue={credentials?.erasureToken ?? ""}
                  maxLength={64}
                  required
                  autoComplete="off"
                />
              </label>
              <button>Borrar mi consulta comercial</button>
            </fieldset>
          </form>
        </section>
        <a href="/privacidad">Controlar la medición opcional</a>
      </main>
    </SiteShell>
  );
}
