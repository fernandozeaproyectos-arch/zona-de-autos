import { articleHead, pageHead } from "@/features/seo/head";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getArticle } from "@/features/magazine/functions";
import { articleUrl } from "@/features/magazine/model";
import { ArticlePage, ArticleMissing, ArticleUnavailable } from "@/components/site/article-page";
export const Route = createFileRoute("/articulos/$slug")({
  loader: async ({ params }) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug) || params.slug.length > 180)
      throw notFound();
    const result = await getArticle({ data: { slug: params.slug } });
    if (result.status === "not_found") throw notFound();
    if (result.status === "redirect")
      throw redirect({ href: articleUrl(result.slug), statusCode: 301 });
    return result;
  },
  head: ({ loaderData }) =>
    loaderData?.status === "found"
      ? articleHead(loaderData.article, loaderData.seoContext)
      : pageHead({
          title: "Publicación no disponible | Zona de Autos",
          description: "Esta publicación no está disponible.",
          path: "/articulos",
          eligible: false,
        }),
  component: ArticleRoutePage,
  notFoundComponent: ArticleMissing,
});

function ArticleRoutePage() {
  const result = Route.useLoaderData();
  return result.status === "found" ? (
    <ArticlePage article={result.article} related={result.related} />
  ) : (
    <ArticleUnavailable />
  );
}
