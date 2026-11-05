import type { ArticleListing as Listing } from "@/features/magazine/model";
import { categoryUrl } from "@/features/magazine/model";
import { SiteShell } from "./site-shell";
import { ArticleCard } from "./article-card";
export function ArticleListing({ listing }: { listing: Listing }) {
  const base = listing.category ? categoryUrl(listing.category) : "/articulos";
  return (
    <SiteShell>
      <main id="contenido" className="site-container magazine-listing" tabIndex={-1}>
        <a href="/" className="article-breadcrumbs">
          ← Volver a la portada
        </a>
        <span className="eyebrow">EXPLORA LA REVISTA</span>
        <h1>{listing.title}</h1>
        <p className="listing-intro">
          Contenido publicado, contexto y fuentes para seguir el mundo del automóvil.
        </p>
        <section aria-labelledby="listing-articles-title">
          <h2 id="listing-articles-title" className="visually-hidden">
            Publicaciones disponibles
          </h2>
          {listing.articles.length ? (
            <div className="magazine-grid">
              {listing.articles.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <div className="module-empty">
              <p>
                {listing.status === "unavailable"
                  ? "No podemos cargar las publicaciones ahora. Inténtalo más tarde."
                  : listing.page > 1
                    ? "No hay más publicaciones en esta página."
                    : "Todavía no hay artículos publicados en esta sección."}
              </p>
              <span>Las próximas publicaciones aparecerán aquí cuando estén listas.</span>
            </div>
          )}
        </section>
        {(listing.page > 1 || listing.hasMore) && (
          <nav className="listing-pagination" aria-label="Paginación">
            {listing.page > 1 && <a href={`${base}?page=${listing.page - 1}`}>← Anterior</a>}
            <span>Página {listing.page}</span>
            {listing.hasMore && <a href={`${base}?page=${listing.page + 1}`}>Siguiente →</a>}
          </nav>
        )}
      </main>
    </SiteShell>
  );
}
export function SectionMissing() {
  return (
    <SiteShell>
      <main id="contenido" className="site-container public-empty-page" tabIndex={-1}>
        <h1>Sección no encontrada</h1>
        <p>La sección solicitada no está disponible.</p>
        <a href="/">Volver a la portada</a>
      </main>
    </SiteShell>
  );
}
