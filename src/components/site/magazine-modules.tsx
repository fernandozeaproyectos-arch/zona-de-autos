import { ResponsiveImage } from "@/components/content/responsive-image";
import { PlaySquare } from "lucide-react";
import { articleUrl, publicationDate, type HomeSection } from "@/features/magazine/model";
import { ArticleCard } from "./article-card";
import { Arrow } from "./site-shell";
const moreLinks: Record<string, string> = {
  latest: "/articulos",
  launches: "/secciones/nuevos-modelos",
  technology: "/secciones/tecnologia",
  stories: "/secciones/cultura",
  comparisons: "/secciones/pruebas-y-comparativas",
  guides: "/secciones/guias",
};
export function MagazineModule({
  section,
  unavailable = false,
}: {
  section: HomeSection;
  unavailable?: boolean;
}) {
  const { module, articles } = section;
  if (module.id === "ia")
    return (
      <aside className="site-container magazine-ia">
        <div>
          <span className="eyebrow">PREGUNTA CON FUENTES INTERNAS</span>
          <h2>{module.title}</h2>
          <p>{module.description}</p>
        </div>
        <a className="primary-link" href="/zona-ia">
          Conoce Zona IA <Arrow />
        </a>
      </aside>
    );
  return (
    <section
      className={`magazine-module site-container magazine-module-${module.id}`}
      aria-labelledby={`module-${module.id}-title`}
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {module.id === "selection"
              ? "LA MIRADA DEL EQUIPO"
              : module.id === "videos"
                ? "OTRA FORMA DE VIVIR EL AUTOMÓVIL"
                : "LA REVISTA"}
          </span>
          <h2 id={`module-${module.id}-title`}>
            {module.title}
            <span className="brand-dot">.</span>
          </h2>
        </div>
        {moreLinks[module.id] && (
          <a className="module-more" href={moreLinks[module.id]}>
            Ver publicaciones <Arrow />
          </a>
        )}
      </div>
      <p className="module-description">{module.description}</p>
      {articles.length ? (
        <div
          className={`magazine-grid ${module.id === "selection" ? "magazine-grid-selection" : ""}`}
        >
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      ) : (
        <div className="module-empty">
          {module.id === "videos" && <PlaySquare aria-hidden="true" size={28} />}
          <p>
            {unavailable
              ? "No podemos cargar este módulo ahora. Inténtalo más tarde."
              : module.id === "selection"
                ? "El equipo editorial aún no ha seleccionado publicaciones para este espacio."
                : module.id === "videos"
                  ? "Todavía no hay videos publicados."
                  : "Todavía no hay artículos publicados en este espacio."}
          </p>
          <span>Solo aparecerá contenido revisado y publicado por el equipo.</span>
        </div>
      )}
    </section>
  );
}
export function MagazineHero({ section }: { section: HomeSection | undefined }) {
  const article = section?.articles[0];
  if (!section)
    return (
      <div className="site-container magazine-compact-title">
        <h1>Zona de Autos</h1>
      </div>
    );
  return (
    <section
      className={`hero site-container ${article ? "magazine-hero-published" : "premium-introduction"}`}
      aria-labelledby="hero-title"
    >
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="red-rule" />
          {article
            ? section.module.title.toLocaleUpperCase("es")
            : "LA REVISTA PARA QUIENES VIVEN EL AUTOMÓVIL"}
        </div>
        {article?.format === "patrocinado" && (
          <p className="sponsored-label">Contenido patrocinado · {article.sponsor?.name}</p>
        )}
        <h1 id="hero-title">
          {article ? (
            <a href={articleUrl(article.slug)}>{article.title}</a>
          ) : (
            <>
              El automóvil,
              <br />
              <span>con perspectiva.</span>
            </>
          )}
        </h1>
        <div className="hero-bottom">
          <p>
            {article ? (
              article.excerpt
            ) : (
              <>
                Actualidad, análisis, tecnología y cultura del motor.
                <br className="desktop-break" /> Una mirada que va más allá del volante.
              </>
            )}
          </p>
          <a href={article ? articleUrl(article.slug) : "#areas"} className="primary-link">
            {article ? "Leer artículo" : "Explora tu zona"} <Arrow />
          </a>
        </div>
        {article && (
          <p className="hero-byline">
            Por <strong>{article.author.name}</strong>
            <span aria-hidden="true">·</span>
            <time dateTime={article.publishedAt}>{publicationDate(article.publishedAt)}</time>
            <span>{article.readingMinutes} min de lectura</span>
          </p>
        )}
      </div>
      {!article && (
        <aside className="premium-perspective" aria-labelledby="perspective-title">
          <span className="eyebrow">NUESTRA MIRADA</span>
          <h2 id="perspective-title">La pasión nos mueve. El criterio nos guía.</h2>
          <p>Fuentes a la vista, contexto para entender y una lectura que merece tu tiempo.</p>
          <a className="module-more" href="/articulos">
            Explorar la revista <Arrow />
          </a>
          <span className="premium-publishing-note">
            Las publicaciones aparecerán cuando el equipo las revise y publique.
          </span>
        </aside>
      )}
      {article?.cover && (
        <a className="hero-cover" href={articleUrl(article.slug)} tabIndex={-1} aria-hidden="true">
          <ResponsiveImage
            asset={article.cover}
            priority
            sizes="(max-width: 760px) 100vw, 1240px"
          />
        </a>
      )}
      <div className="hero-road" aria-hidden="true">
        <span>01 — 08</span>
        <div />
        <span>EL CAMINO EMPIEZA AQUÍ</span>
      </div>
    </section>
  );
}
