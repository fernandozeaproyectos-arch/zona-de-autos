import { AdSlot } from "./business-widgets";
import { useState, type FormEvent } from "react";
import { BookOpen, Calculator, Compass, Plus, Scale } from "lucide-react";
import { JourneyPlanner } from "./journey-planner";
import { editorialAreas, searchAreas } from "@/features/navigation/areas";
import { emptyHomepage, type HomepageData } from "@/features/magazine/model";
import { MagazineHero, MagazineModule } from "./magazine-modules";
import { Arrow, SiteShell } from "./site-shell";

export function EditorialHome({ data = emptyHomepage() }: { data?: HomepageData }) {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const results = searchAreas(submitted ?? "");
  const sections = data.sections.filter((section) => section.module.id !== "hero");
  const empty = sections.every((section) => section.articles.length === 0);
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(query);
  };

  return (
    <SiteShell home>
      <main id="contenido" tabIndex={-1}>
        <MagazineHero section={data.sections.find((section) => section.module.id === "hero")} />
        <JourneyPlanner />
        <nav className="discovery-shortcuts site-container" aria-label="Explora y decide">
          <div className="discovery-section-intro">
            <h2>¿Por dónde empezamos?</h2>
            <p>Cuatro caminos para encontrar tus respuestas.</p>
          </div>
          <div className="discovery-shortcut-grid">
            {[
              {
                href: "/articulos",
                title: "La revista",
                description: "Noticias, historias y guías con fuentes a la vista.",
                icon: BookOpen,
              },
              {
                href: "/vehiculos",
                title: "Marcas y modelos",
                description: "Explora fichas, versiones y datos disponibles.",
                icon: Compass,
              },
              {
                href: "/comparador",
                title: "Comparar",
                description: "Pon de 2 a 3 vehículos frente a frente.",
                icon: Scale,
              },
              {
                href: "/calculadoras",
                title: "Calcular",
                description: "Financiamiento y costo de propiedad, con supuestos claros.",
                icon: Calculator,
              },
            ].map(({ href, title, description, icon: Icon }) => (
              <a key={href} href={href}>
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <strong>{title}</strong>
                  <span>{description}</span>
                </span>
                <Arrow />
              </a>
            ))}
          </div>
        </nav>
        {data.status === "unavailable" && (
          <p className="site-container publication-notice" role="status">
            No podemos cargar las publicaciones ahora. Inténtalo de nuevo más tarde.
          </p>
        )}
        <section
          id="buscar"
          className="search-section site-container"
          aria-labelledby="search-title"
        >
          <div>
            <span className="eyebrow">ENCUENTRA TU CAMINO</span>
            <h2 id="search-title">¿Qué te mueve?</h2>
          </div>
          <div className="search-content">
            <form role="search" onSubmit={search}>
              <label htmlFor="area-search" className="visually-hidden">
                Buscar entre las ocho áreas
              </label>
              <input
                id="area-search"
                type="search"
                maxLength={120}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tecnología, guías, nuevos modelos…"
                aria-describedby="search-help"
              />
              <button type="submit">
                Buscar <span aria-hidden="true">→</span>
              </button>
            </form>
            <p id="search-help">
              Busca por áreas temáticas. Para leer artículos, entra en una sección o visita{" "}
              <a href="/articulos">todas las publicaciones</a> o usa el{" "}
              <a href="/buscar">buscador de artículos, marcas y modelos</a>.
            </p>
            {submitted !== null && (
              <div className="search-results">
                <p role="status">
                  {results.length
                    ? results.length === 1
                      ? "1 área encontrada"
                      : `${results.length} áreas encontradas`
                    : "No encontramos áreas con ese término. Prueba con otra palabra."}
                </p>
                {results.length > 0 && (
                  <ul>
                    {results.map((area) => (
                      <li key={area.id}>
                        <a href={`#${area.id}`}>
                          {area.name} <Arrow />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        <section id="areas" className="areas-section site-container" aria-labelledby="areas-title">
          <div className="section-heading">
            <div>
              <span className="eyebrow">OCHO MIRADAS. UNA MISMA PASIÓN.</span>
              <h2 id="areas-title">
                Encuentra tu zona<span className="brand-dot">.</span>
              </h2>
            </div>
            <span className="section-caption">DEL PRIMER VISTAZO AL ÚLTIMO DETALLE</span>
          </div>
          <div className="area-grid">
            {editorialAreas.map((area, index) => (
              <details
                open={index === 0}
                id={area.id}
                key={area.id}
                className="area-card"
                tabIndex={-1}
                aria-labelledby={`${area.id}-title`}
              >
                <summary>
                  <span className="area-number">{String(index + 1).padStart(2, "0")}</span>
                  <h3 id={`${area.id}-title`}>{area.name}</h3>
                  <Plus size={20} aria-hidden="true" />
                </summary>
                <p>{area.description}</p>
                <div className="card-status">
                  <a href={`/secciones/${area.id}`}>Explorar publicaciones</a>
                  <Arrow />
                </div>
              </details>
            ))}
          </div>
        </section>
        <div className={empty ? "discovery-empty-modules" : "discovery-modules"}>
          {sections.map((section) => (
            <MagazineModule
              key={section.module.id}
              section={section}
              unavailable={data.status === "unavailable"}
            />
          ))}
        </div>
        <AdSlot slot="home-banner" />
        <aside className="editorial-note site-container">
          <span className="eyebrow">NUESTRO PUNTO DE PARTIDA</span>
          <p>
            La buena información
            <br />
            también <em>deja huella.</em>
          </p>
          <div>
            Cada publicación pasa por revisión editorial y mantiene sus fuentes a la vista. El
            contexto y la verificación son nuestro punto de partida.
          </div>
        </aside>
      </main>
    </SiteShell>
  );
}
