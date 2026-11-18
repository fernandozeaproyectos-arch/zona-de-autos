import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getArticles } from "@/portal/functions";
import { headMeta, sectionNames } from "@/portal/model";
import { NewsCards } from "@/portal/news";
const options = (slug: string) =>
  queryOptions({
    queryKey: ["section", slug],
    queryFn: () => getArticles({ data: { section: slug } }),
  });
export const Route = createFileRoute("/seccion/$slug")({
  loader: ({ params, context }) => {
    if (!sectionNames[params.slug]) throw notFound();
    return context.queryClient.ensureQueryData(options(params.slug));
  },
  head: ({ params }) =>
    headMeta(
      sectionNames[params.slug] || "Sección",
      `Noticias de ${sectionNames[params.slug] || "automóviles"} de México y Latinoamérica.`,
      undefined,
      "website",
      `/seccion/${params.slug}`,
    ),
  component: () => {
    const { slug } = Route.useParams();
    const { data } = useSuspenseQuery(options(slug));
    return (
      <div className="page">
        <div className="pagehead">
          <p className="kicker-sm">Secciones</p>
          <h1>{sectionNames[slug]}</h1>
          <p>{data.total} artículos disponibles.</p>
        </div>
        {data.articles.length ? (
          <NewsCards articles={data.articles} />
        ) : (
          <div className="empty">Todavía no hay publicaciones en esta sección.</div>
        )}
      </div>
    );
  },
});
