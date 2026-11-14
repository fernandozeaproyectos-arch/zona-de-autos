import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getArticles } from "@/portal/functions";
import { headMeta } from "@/portal/model";
import { ArticleView } from "@/portal/news";
export const Route = createFileRoute("/news/$slug")({
  loader: async ({ params }) => {
    const id = Number(params.slug.match(/-(\d+)$/)?.[1]);
    if (!id) throw notFound();
    const { articles } = await getArticles({ data: { id } });
    const article = articles[0];
    if (!article) throw notFound();
    if (params.slug !== article.slug)
      throw redirect({ to: "/news/$slug", params: { slug: article.slug }, statusCode: 301 });
    return article;
  },
  head: ({ loaderData: a }) =>
    headMeta(
      a?.title_es || "Noticia",
      a?.summary_es.slice(0, 155) || "Noticias de la industria automotriz.",
      a?.image_path || undefined,
      "article",
    ),
  component: () => {
    const a = Route.useLoaderData();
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
        <ArticleView article={a} />
      </>
    );
  },
});
