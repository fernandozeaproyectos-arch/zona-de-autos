import { BusinessPanel } from "./business-panel";
import { CommunityManager } from "./community-manager";
import { VehicleManager } from "./vehicle-manager";
import { useEffect, useState, type FormEvent } from "react";
import type { Actor, ArticleDetail, ArticleSummary, References } from "@/features/cms/model";
import { isReviewer, stateLabels } from "@/features/cms/model";
import { ApiError, cmsApi } from "./cms-api";
import { ArticleEditor } from "./article-editor";
import { ReferenceManager } from "./reference-manager";
import { RssManager } from "./rss-manager";
import { EventManager } from "./event-manager";
import { FactManager } from "./fact-manager";
import { GlossaryManager } from "./glossary-manager";
import { HomepageManager } from "./homepage-manager";
import { OperationsPanel } from "./operations-panel";
import { UserManager } from "./user-manager";
import "./cms.css";

export function CmsPanel() {
  const [actor, setActor] = useState<Actor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [refs, setRefs] = useState<References | null>(null);
  const [tab, setTab] = useState<
    | "articles"
    | "references"
    | "users"
    | "homepage"
    | "rss"
    | "events"
    | "facts"
    | "glossary"
    | "operations"
    | "vehicles"
    | "community"
    | "business"
  >("articles");
  const [editing, setEditing] = useState<ArticleDetail | null | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const refresh = async () => {
    const [list, references] = await Promise.all([
      cmsApi<ArticleSummary[]>("/articles"),
      cmsApi<References>("/references"),
    ]);
    setArticles(list);
    setRefs(references);
  };
  useEffect(() => {
    try {
      const preference = localStorage.getItem("zona-theme");
      document.documentElement.classList.toggle(
        "dark",
        preference === "dark" ||
          (preference !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches),
      );
    } catch {
      /* The editor also works without optional browser storage. */
    }
  }, []);
  useEffect(() => {
    let disposed = false;
    void cmsApi<{ actor: Actor }>("/session")
      .then(async (result) => {
        if (disposed) return;
        setActor(result.actor);
        await refresh();
      })
      .catch((e) => {
        if (!disposed && !(e instanceof ApiError && e.status === 401))
          setError(e instanceof Error ? e.message : "CMS no disponible.");
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, []);
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const result = await cmsApi<{ actor: Actor }>("/login", {
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      form.reset();
      setActor(result.actor);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setEditing(await cmsApi<ArticleDetail>(`/articles/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo abrir el artículo.");
    } finally {
      setBusy(false);
    }
  };
  const saved = async (id: string) => {
    await refresh();
    setEditing(await cmsApi<ArticleDetail>(`/articles/${id}`));
    setNotice("Cambio guardado en el servidor.");
  };
  const logout = async () => {
    setBusy(true);
    try {
      await cmsApi("/logout", {});
      setActor(null);
      setEditing(undefined);
      setRefs(null);
      setArticles([]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cerrar sesión.");
    } finally {
      setBusy(false);
    }
  };
  const processScheduled = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await cmsApi<{ published: number }>("/schedule/run", {});
      await refresh();
      setNotice(`Publicaciones programadas procesadas: ${result.published}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron procesar las publicaciones.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cms">
      <a className="cms-skip" href="#cms-main">
        Saltar al contenido
      </a>
      <header className="cms-header">
        <a href="/">
          ZonaDeAutos.com <span>/ Editorial</span>
        </a>
        {actor && (
          <div>
            <span>
              {actor.displayName} · {actor.role}
            </span>
            <button disabled={busy} onClick={logout}>
              Cerrar sesión
            </button>
          </div>
        )}
      </header>
      <main id="cms-main" className="cms-main">
        <h1>Centro editorial</h1>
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
        {loading ? (
          <p role="status">Comprobando sesión…</p>
        ) : !actor ? (
          <section className="cms-login">
            <span className="cms-kicker">ACCESO RESTRINGIDO</span>
            <h2>Iniciar sesión</h2>
            <p>
              Accede con una cuenta editorial creada por el administrador. No hay registro público.
            </p>
            <form onSubmit={login}>
              <fieldset disabled={busy}>
                <legend>Credenciales editoriales</legend>
                <label>
                  Correo
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    maxLength={254}
                  />
                </label>
                <label>
                  Contraseña
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                  />
                </label>
                <button type="submit">{busy ? "Comprobando…" : "Entrar al CMS"}</button>
              </fieldset>
            </form>
          </section>
        ) : editing !== undefined && refs ? (
          <ArticleEditor
            key={editing ? `${editing.id}-${editing.lock_version}` : "new"}
            actor={actor}
            article={editing}
            refs={refs}
            onSaved={saved}
            onClose={() => {
              setEditing(undefined);
              setNotice("");
            }}
          />
        ) : (
          <>
            <nav className="cms-tabs" aria-label="Áreas del CMS">
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "business"} onClick={() => setTab("business")}>
                  Monetización y analítica
                </button>
              )}
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "community"} onClick={() => setTab("community")}>
                  Comunidad
                </button>
              )}
              <button aria-pressed={tab === "vehicles"} onClick={() => setTab("vehicles")}>
                Vehículos
              </button>
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "operations"} onClick={() => setTab("operations")}>
                  Operación y calendario
                </button>
              )}
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "glossary"} onClick={() => setTab("glossary")}>
                  Glosario editorial
                </button>
              )}
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "facts"} onClick={() => setTab("facts")}>
                  Fichas factuales
                </button>
              )}
              <button aria-pressed={tab === "articles"} onClick={() => setTab("articles")}>
                Artículos
              </button>
              <button aria-pressed={tab === "references"} onClick={() => setTab("references")}>
                Fuentes y medios
              </button>
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "events"} onClick={() => setTab("events")}>
                  Acontecimientos
                </button>
              )}
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "rss"} onClick={() => setTab("rss")}>
                  RSS y monitoreo
                </button>
              )}
              {isReviewer(actor.role) && (
                <button aria-pressed={tab === "homepage"} onClick={() => setTab("homepage")}>
                  Portada
                </button>
              )}
              {["superadministrador", "administrador"].includes(actor.role) && (
                <button aria-pressed={tab === "users"} onClick={() => setTab("users")}>
                  Usuarios y roles
                </button>
              )}
            </nav>
            {tab === "articles" ? (
              <section>
                <div className="cms-title-row">
                  <div>
                    <span className="cms-kicker">CONTROL DE CONTENIDO</span>
                    <h2>Artículos</h2>
                  </div>
                  <div className="cms-toolbar">
                    <button
                      disabled={busy || !refs}
                      onClick={() => {
                        setEditing(null);
                        setNotice("");
                      }}
                    >
                      Crear artículo
                    </button>
                    {isReviewer(actor.role) && (
                      <button disabled={busy} onClick={processScheduled}>
                        Procesar programados vencidos
                      </button>
                    )}
                  </div>
                </div>
                <p>
                  Solo ves los artículos a los que tu cuenta tiene acceso. La publicación exige
                  revisión independiente.
                </p>
                {!articles.length ? (
                  <div className="cms-empty">
                    Todavía no hay artículos. Crea tu primer borrador para comenzar.
                  </div>
                ) : (
                  <ul className="cms-records">
                    {articles.map((article) => (
                      <li key={article.id}>
                        <div>
                          <span className="cms-badge">{stateLabels[article.state]}</span>
                          <h3>{article.title}</h3>
                          <p>Actualizado: {new Date(article.updated_at).toLocaleString("es")}</p>
                        </div>
                        <button disabled={busy} onClick={() => open(article.id)}>
                          Abrir artículo
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : tab === "references" && refs ? (
              <ReferenceManager actor={actor} refs={refs} onRefresh={refresh} />
            ) : tab === "vehicles" && refs ? (
              <VehicleManager actor={actor} refs={refs} />
            ) : tab === "business" ? (
              <BusinessPanel />
            ) : tab === "community" ? (
              <CommunityManager actor={actor} />
            ) : tab === "operations" ? (
              <OperationsPanel actor={actor} />
            ) : tab === "glossary" ? (
              <GlossaryManager />
            ) : tab === "facts" ? (
              <FactManager />
            ) : tab === "events" ? (
              <EventManager />
            ) : tab === "rss" ? (
              <RssManager />
            ) : tab === "homepage" ? (
              <HomepageManager />
            ) : tab === "users" ? (
              <UserManager actor={actor} />
            ) : null}
          </>
        )}
      </main>
      <footer className="cms-footer">
        Área editorial privada · Las acciones y revisiones se registran en el servidor.
      </footer>
    </div>
  );
}
