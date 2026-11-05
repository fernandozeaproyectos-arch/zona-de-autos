import { useEffect, useState } from "react";
import { SiteShell } from "./site-shell";
import { LocalFavorites } from "./favorites";
import { interact, forgetInteraction } from "@/features/community/client";
import type { AdvisorResponse, Favorite } from "@/features/community/model";
import type { listPolls } from "@/features/community/service.server";
import type { resolveFavorites } from "@/features/community/advisor.server";
import "./community.css";
function Consent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <label className="interaction-consent">
      <input
        type="checkbox"
        disabled={!ready}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      Acepto una cookie funcional de interacción por 30 días para limitar consultas y evitar votos
      repetidos. No es seguimiento publicitario. Puedo borrar mi sesión y votos desde Comunidad.
    </label>
  );
}
export function AdvisorPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [consent, setConsent] = useState(false),
    [question, setQuestion] = useState(""),
    [result, setResult] = useState<AdvisorResponse | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <SiteShell>
      <main id="contenido" className="site-container community-page" tabIndex={-1}>
        <span className="eyebrow">ASESOR CON FUENTES INTERNAS</span>
        <h1>Zona IA</h1>
        <p>
          Consulta marcas, modelos o temas del medio. Este asesor recupera extractos publicados y
          cita su origen. No hay un modelo generativo conectado: no evalúa cuál auto debes comprar
          ni completa datos faltantes.
        </p>
        <form
          method="post"
          data-insight="advisor_query"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setResult(null);
            setBusy(true);
            try {
              setResult(await interact<AdvisorResponse>("/advisor", { question }, consent));
            } catch (e) {
              setError(e instanceof Error ? e.message : "No se pudo consultar.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Tu pregunta o tema
            <input
              name="question"
              disabled={!ready}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              minLength={2}
              maxLength={160}
              required
              autoComplete="off"
            />
          </label>
          <p>
            No incluyas nombre, correo, placas ni datos personales. La pregunta se procesa para
            recuperar contenido; no se guarda en la base de datos ni se envía a proveedores IA.
          </p>
          <Consent checked={consent} onChange={setConsent} />
          <button disabled={!ready || busy}>
            {busy ? "Consultando fuentes…" : "Consultar fuentes internas"}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        {result && (
          <section aria-live="polite">
            <h2>
              {result.status === "answered" ? "Fuentes encontradas" : "Evidencia insuficiente"}
            </h2>
            <p>{result.message}</p>
            <ol className="advisor-citations">
              {result.citations.map((c) => (
                <li key={`${c.kind}:${c.id}`}>
                  <h3>
                    <a href={c.url}>{c.title}</a>
                  </h3>
                  <blockquote>{c.extract}</blockquote>
                  <p>
                    {c.kind === "article" ? "Artículo" : "Ficha"} ·{" "}
                    {c.kind === "article" ? "Publicación/actualización:" : "Fecha de revisión:"}{" "}
                    <time dateTime={c.publishedAt}>
                      {new Date(c.publishedAt).toLocaleDateString("es-CO", {
                        timeZone: "America/Bogota",
                      })}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
          </section>
        )}
        <p>
          Las fuentes relacionadas pueden no resolver todos los matices de tu pregunta. Para precios
          vigentes consulta país, año y fecha de la ficha; una referencia no garantiza inventario.
        </p>
        <nav aria-label="Herramientas relacionadas">
          <a href="/comparador">Comparar vehículos</a>
          <a href="/calculadoras">Calculadoras</a>
          <a href="/comunidad">Comunidad y privacidad</a>
        </nav>
      </main>
    </SiteShell>
  );
}
type Polls = Awaited<ReturnType<typeof listPolls>>;
function Poll({ poll, consent }: { poll: Polls[number]; consent: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [choice, setChoice] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<{
      state: string;
      counts: { label: string; count: number }[];
    } | null>(null);
  return (
    <form
      className="community-poll"
      data-insight="poll_vote"
      method="post"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        if (choice === null) {
          setError("Elige una opción antes de votar.");
          return;
        }
        setBusy(true);
        try {
          setResult(await interact("/vote", { pollId: poll.id, choice }, consent));
        } catch (e) {
          setError(e instanceof Error ? e.message : "No se pudo registrar el voto.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={!ready || busy || !!result}>
        <legend>{poll.question}</legend>
        {poll.choices.map((c, i) => (
          <label key={i}>
            <input
              type="radio"
              name={`poll-${poll.id}`}
              value={i}
              checked={choice === i}
              onChange={() => setChoice(i)}
            />
            {c}
          </label>
        ))}
      </fieldset>
      <p>
        Cierre:{" "}
        <time dateTime={new Date(poll.ends_at).toISOString()}>
          {new Date(poll.ends_at).toLocaleString("es-CO", { timeZone: "America/Bogota" })} (Bogotá)
        </time>
      </p>
      <button disabled={!ready || busy || !!result}>
        {busy ? "Registrando…" : "Registrar voto"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          <p>
            {result.state === "recorded"
              ? "Voto registrado."
              : "Esta sesión ya registró un voto; no se duplicó."}
          </p>
          <ul>
            {result.counts.map((c) => (
              <li key={c.label}>
                {c.label}: {c.count} votos
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
export function CommunityPage({ polls, error: loadError }: { polls: Polls; error?: string }) {
  const [consent, setConsent] = useState(false),
    [notice, setNotice] = useState(""),
    [epoch, setEpoch] = useState(0),
    [error, setError] = useState(""),
    [favorites, setFavorites] = useState<Awaited<ReturnType<typeof resolveFavorites>> | null>(null);
  const resolve = async (items: Favorite[]) => {
    setError("");
    setFavorites(null);
    try {
      setFavorites(await interact("/favorites", items, consent));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo consultar.");
    }
  };
  return (
    <SiteShell>
      <main id="contenido" className="site-container community-page" tabIndex={-1}>
        <h1>Comunidad</h1>
        <p>
          Participa de forma voluntaria. Encuestas, favoritos y newsletter tienen propósitos y
          permisos separados.
        </p>
        <section>
          <h2>Tu privacidad</h2>
          <p>
            Solo al interactuar se crea una sesión aleatoria funcional de 30 días, sin guardar IP ni
            huella del dispositivo en la aplicación. Las encuestas guardan la opción vinculada a esa
            sesión; los límites usan contadores temporales. No pedimos cuentas de lector ni datos
            personales.
          </p>
          <Consent checked={consent} onChange={setConsent} />
          <button
            type="button"
            onClick={async () => {
              setError("");
              try {
                await forgetInteraction();
                setConsent(false);
                setEpoch((v) => v + 1);
                setNotice(
                  "Sesión y votos eliminados. Los favoritos locales se borran por separado.",
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo borrar la sesión.");
              }
            }}
          >
            Borrar sesión y mis votos
          </button>
          {notice && <p role="status">{notice}</p>}
        </section>
        {error && <p role="alert">{error}</p>}
        <section>
          <h2>Encuestas editoriales</h2>
          <p>
            Participación voluntaria, un voto por sesión de navegador, sin muestreo estadístico: los
            resultados no son representativos ni rankings de calidad. Borrar la sesión elimina sus
            votos y cambia los conteos. Cambiar de navegador puede eludir este control; no usamos
            rastreo para impedirlo.
          </p>
          {loadError ? (
            <p role="alert">{loadError}</p>
          ) : polls.length ? (
            polls.map((p) => <Poll key={`${epoch}:${p.id}`} poll={p} consent={consent} />)
          ) : (
            <p>No hay encuestas abiertas.</p>
          )}
        </section>
        <LocalFavorites
          onResolve={(items) => void resolve(items)}
          onClear={() => setFavorites(null)}
        />
        {favorites && (
          <section aria-live="polite">
            <h2>Contenido de tus favoritos</h2>
            {!favorites.items.length && <p>No hay favoritos públicos disponibles.</p>}
            <ul>
              {favorites.items.map((f) => (
                <li key={`${f.kind}:${f.id}`}>
                  <a href={f.url}>{f.title}</a>
                </li>
              ))}
            </ul>
            {favorites.unavailable > 0 && (
              <p>
                {favorites.unavailable} selecciones ya no están disponibles públicamente. No se
                sustituyen ni se muestran copias almacenadas.
              </p>
            )}
          </section>
        )}
        <section>
          <h2>Newsletter · próxima etapa</h2>
          <p>
            Las suscripciones todavía no están disponibles. No recogemos ni enviamos correos. Se
            activarán con proveedor y remitente verificados, aviso de privacidad y plazos de
            conservación, confirmación por correo antes de suscribirte y baja en cada envío. La
            autorización para encuestas o favoritos nunca te suscribe.
          </p>
          <button disabled>Newsletter aún no disponible</button>
        </section>
        <a href="/zona-ia">Consultar el asesor con fuentes internas →</a>
      </main>
    </SiteShell>
  );
}
