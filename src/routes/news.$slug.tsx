import { createFileRoute, notFound, redirect, Link } from "@tanstack/react-router";
import { getArticles } from "@/portal/functions";
import { headMeta } from "@/portal/model";
import { relatedArticles } from "@/portal/related";
import { ArticleNewsletter, ArticleView } from "@/portal/news";
export const Route = createFileRoute("/news/$slug")({
  loader: async ({ params }) => {
    const id = Number(params.slug.match(/-(\d+)$/)?.[1]);
    if (!id) throw notFound();
    const [{ articles }, recent] = await Promise.all([
      getArticles({ data: { id } }),
      getArticles({ data: { page: 1 } }).catch(() => ({ articles: [] })),
    ]);
    const article = articles[0];
    if (!article) throw notFound();
    if (params.slug !== article.slug)
      throw redirect({ to: "/news/$slug", params: { slug: article.slug }, statusCode: 301 });
    return { article, related: relatedArticles(article, recent.articles) };
  },
  head: ({ loaderData }) =>
    headMeta(
      loaderData?.article.title_es || "Noticia",
      loaderData?.article.summary_es.slice(0, 155) || "Noticias de la industria automotriz.",
      loaderData?.article.image_path || undefined,
      "article",
    ),
  component: () => {
    const { article: a, related } = Route.useLoaderData();
    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "NewsArticle",
              headline: a.title_es,
              description: a.summary_es,
              image: a.image_path,
              datePublished: new Date((a.published_at || a.fetched_at) * 1000).toISOString(),
              author: { "@type": "Organization", name: a.source_name },
              publisher: { "@type": "Organization", name: "ZonaDeAutos.com" },
            }).replace(/</g, "\\u003c"),
          }}
        />
        <div className="article-layout">
          <ArticleView article={a} />
          <aside className="article-sidebar" aria-label="Más noticias y newsletter">
            <section className="related-news" aria-labelledby="related-heading">
              <span className="kicker-sm">SIGUE LEYENDO</span>
              <h2 id="related-heading">Noticias relacionadas</h2>
              {related.length ? (
                related.map((item) => (
                  <Link
                    key={item.id}
                    className="related-news-item"
                    to="/news/$slug"
                    params={{ slug: item.slug }}
                  >
                    <img src={item.image_path || item.image_url || ""} alt="" loading="lazy" />
                    <div>
                      <span>{item.source_name}</span>
                      <h3>{item.title_es}</h3>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="related-empty">Pronto encontrarás más noticias aquí.</p>
              )}
            </section>
            <ArticleNewsletter />
          </aside>
        </div>
      </>
    );
  },
});
