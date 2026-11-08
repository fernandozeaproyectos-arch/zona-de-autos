import { ResponsiveImage } from "@/components/content/responsive-image";
import { PlaySquare } from "lucide-react";
import { articleUrl, publicationDate, type HomeSection } from "@/features/magazine/model";
import { ArticleCard } from "./article-card";
import { Arrow } from "./site-shell";
import { CinematicHero } from "./cinematic-hero";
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
  if (!article) return <CinematicHero />;
  return (
    <section className="hero site-container magazine-hero-published" aria-labelledby="hero-title">
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="red-rule" />
          {section.module.title.toLocaleUpperCase("es")}
        </div>
        {article.format === "patrocinado" && (
          <p className="sponsored-label">Contenido patrocinado · {article.sponsor?.name}</p>
        )}
        <h1 id="hero-title">
          <a href={articleUrl(article.slug)}>{article.title}</a>
        </h1>
        <div className="hero-bottom">
          <p>{article.excerpt}</p>
          <a href={articleUrl(article.slug)} className="primary-link">
            Leer artículo <Arrow />
          </a>
        </div>
        <p className="hero-byline">
          Por <strong>{article.author.name}</strong>
          <span aria-hidden="true">·</span>
          <time dateTime={article.publishedAt}>{publicationDate(article.publishedAt)}</time>
          <span>{article.readingMinutes} min de lectura</span>
        </p>
      </div>
      {article.cover && (
        <a className="hero-cover" href={articleUrl(article.slug)} tabIndex={-1} aria-hidden="true">
          <ResponsiveImage asset={article.cover} priority sizes="100vw" />
        </a>
      )}
    </section>
  );
}
