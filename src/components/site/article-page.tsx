import { AdSlot } from "./business-widgets";
import { AffiliateDisclosure } from "@/components/content/affiliate-disclosure";
import { FavoriteButton } from "./favorites";
import "./community.css";
import { ResponsiveImage } from "@/components/content/responsive-image";
import { vehicleUrl } from "@/features/vehicles/model";
import { formatLabels } from "@/features/cms/model";
import {
  articleUrl,
  categoryUrl,
  publicationDate,
  type PublicArticle,
} from "@/features/magazine/model";
import { ContentBlocks } from "@/components/content/content-blocks";
import { SiteShell } from "./site-shell";
import { ArticleCard } from "./article-card";
export function ArticlePage({
  article,
  related = [],
}: {
  article: PublicArticle;
  related?: PublicArticle[];
}) {
  return (
    <SiteShell>
      <main id="contenido" tabIndex={-1}>
        <article className={`magazine-article format-${article.format}`}>
          <header className="article-header site-container">
            <nav className="article-breadcrumbs" aria-label="Ruta de navegación">
              <a href="/">Inicio</a>
              <span aria-hidden="true">/</span>
              <a href={categoryUrl(article.category.slug)}>{article.category.name}</a>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{article.title}</span>
            </nav>
            <div className="article-kicker">
              <span>{formatLabels[article.format]}</span>
              <span className="article-kicker-rule" />
            </div>
            {article.format === "patrocinado" && (
              <div className="sponsor-disclosure">
                <strong>Contenido patrocinado</strong>
                <span>Esta publicación cuenta con el patrocinio de {article.sponsor?.name}.</span>
                {article.sponsor?.url && (
                  <a href={article.sponsor.url} rel="sponsored noopener noreferrer" target="_blank">
                    Conocer al patrocinador
                  </a>
                )}
              </div>
            )}
            <h1>{article.title}</h1>
            <p className="article-deck">{article.excerpt}</p>
            <FavoriteButton kind="article" id={article.id} />
            {(article.format === "ranking" || article.blocks.some((b) => b.type === "ranking")) && (
              <aside aria-label="Metodología del ranking">
                <h2>Metodología del ranking</h2>
                {article.rankingMethodology ? (
                  <>
                    <p>
                      <strong>Criterios:</strong> {article.rankingMethodology.criteria}
                    </p>
                    <p>
                      <strong>Alcance:</strong> {article.rankingMethodology.scope}
                    </p>
                    <p>
                      <strong>Fecha de evaluación:</strong>{" "}
                      <time dateTime={article.rankingMethodology.asOf}>
                        {article.rankingMethodology.asOf}
                      </time>
                    </p>
                    <p>
                      <strong>Limitaciones:</strong> {article.rankingMethodology.limitations}
                    </p>
                    <p>
                      Las fuentes documentadas están enlazadas en esta publicación. El orden refleja
                      estos criterios y no un ganador universal.
                    </p>
                  </>
                ) : (
                  <p>
                    Esta publicación anterior no documenta una metodología estructurada. No
                    interpretes su orden como una evaluación universal; su próxima revisión deberá
                    completarla.
                  </p>
                )}
              </aside>
            )}
            <div className="article-byline">
              <span>
                Por <strong>{article.author.name}</strong>
              </span>
              <time dateTime={article.publishedAt}>{publicationDate(article.publishedAt)}</time>
              {article.modifiedAt && article.modifiedAt !== article.publishedAt && (
                <span>
                  Actualizado:{" "}
                  <time dateTime={article.modifiedAt}>{publicationDate(article.modifiedAt)}</time>
                </span>
              )}
              <span>{article.readingMinutes} min de lectura</span>
            </div>
          </header>
          {article.cover && (
            <figure className="site-container article-cover">
              <ResponsiveImage asset={article.cover} priority />
              <figcaption>
                {article.cover.attribution} · {article.cover.license}
              </figcaption>
            </figure>
          )}
          <div className="site-container article-layout">
            <div className="article-copy">
              {article.format === "analisis" && article.keyPoints.length > 0 && (
                <aside className="article-key-points" aria-labelledby="key-points-title">
                  <span className="eyebrow">LA PERSPECTIVA</span>
                  <h2 id="key-points-title">Las claves del análisis</h2>
                  <ul>
                    {article.keyPoints.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                </aside>
              )}
              {article.updateNote && (
                <aside className="article-update">
                  <h2>Nota de actualización</h2>
                  <p>{article.updateNote}</p>
                </aside>
              )}
              <ContentBlocks blocks={article.blocks} media={article.media} />
              <AffiliateDisclosure affiliate={article.affiliate} />
              <footer className="article-evidence">
                <h2>Fuentes de esta publicación</h2>
                <ul>
                  {article.sources.map((source, index) => (
                    <li key={index}>
                      <a href={source.url} rel="noopener noreferrer" target="_blank">
                        {source.title}
                        <span className="visually-hidden"> (se abre en otra pestaña)</span>
                      </a>
                    </li>
                  ))}
                </ul>
                {!!article.vehicles?.length && (
                  <div>
                    <h2>Vehículos relacionados</h2>
                    <ul>
                      {article.vehicles.map((v) => (
                        <li key={v.id}>
                          <a href={vehicleUrl(v)}>{v.name}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {article.tags.length > 0 && (
                  <p>Temas: {article.tags.map((tag) => tag.name).join(" · ")}</p>
                )}
                {article.format === "patrocinado" && (
                  <p className="sponsored-label">
                    Contenido patrocinado por {article.sponsor?.name}.
                  </p>
                )}
              </footer>
            </div>
            <aside className="article-author">
              <span className="eyebrow">QUIÉN FIRMA</span>
              <h2>{article.author.name}</h2>
              {article.author.bio && <p>{article.author.bio}</p>}
              <a href={categoryUrl(article.category.slug)}>Más en {article.category.name} →</a>
              <a href="/articulos">Todas las publicaciones →</a>
            </aside>
          </div>
        </article>
        <AdSlot slot="article-footer" />
        {related.length > 0 && (
          <section className="magazine-module site-container" aria-labelledby="related-title">
            <div className="section-heading">
              <h2 id="related-title">
                Sigue en el camino<span className="brand-dot">.</span>
              </h2>
            </div>
            <div className="magazine-grid">
              {related.map((item) => (
                <ArticleCard key={item.id} article={item} />
              ))}
            </div>
          </section>
        )}
      </main>
    </SiteShell>
  );
}
export function ArticleUnavailable() {
  return (
    <SiteShell>
      <main id="contenido" className="site-container public-empty-page" tabIndex={-1}>
        <span className="eyebrow">VUELVE A INTENTARLO</span>
        <h1>Publicación temporalmente no disponible</h1>
        <p>No podemos consultar esta publicación ahora. Inténtalo de nuevo más tarde.</p>
        <a href="/">Volver a la portada</a>
      </main>
    </SiteShell>
  );
}
export function ArticleMissing() {
  return (
    <SiteShell>
      <main id="contenido" className="site-container public-empty-page" tabIndex={-1}>
        <span className="eyebrow">404</span>
        <h1>Artículo no encontrado</h1>
        <p>
          Esta publicación no está disponible. Puede haberse retirado o la dirección no ser
          correcta.
        </p>
        <a href="/articulos">Ver publicaciones disponibles</a>
      </main>
    </SiteShell>
  );
}
