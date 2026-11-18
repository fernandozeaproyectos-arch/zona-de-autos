import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getArticles } from "@/portal/functions";
import { Carousel, NewsCards, Newsletter } from "@/portal/news";
import { headMeta } from "@/portal/model";
const options = (page: number) =>
  queryOptions({
    queryKey: ["news", page],
    queryFn: () => getArticles({ data: { page } }),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: "always",
  });
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>) => ({
    page: Math.max(1, Math.min(10000, Number(s["page"]) || 1)),
  }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(options(deps["page"])),
  head: ({ loaderData }) =>
    headMeta(
      "Noticias de autos en México y Latinoamérica",
      "Noticias de autos en México y Latinoamérica: lanzamientos, precios, tecnología y novedades de la industria automotriz.",
      loaderData?.articles[0]?.image_path || undefined,
      "website",
      loaderData && loaderData.page > 1 ? `/?page=${loaderData.page}` : "/",
    ),
  component: Home,
});
function Home() {
  const { page } = Route.useSearch();
  const { data } = useSuspenseQuery(options(page));
  return (
    <>
      {page === 1 && <Carousel key={data.articles[0]?.id} articles={data.articles} />}
      <div className="page">
        <div className="section-h">
          <h2>Últimas noticias</h2>
          <Link to="/search" search={{ q: "" }} className="editorial-link">
            Buscar en el archivo →
          </Link>
        </div>
        <div className="latest-layout">
          {data.articles.length ? (
            <NewsCards articles={data.articles} />
          ) : (
            <p className="empty">Las próximas noticias aparecerán aquí.</p>
          )}
        </div>
        {data.total > 12 && (
          <nav className="pagination" aria-label="Paginación">
            {Array.from({ length: Math.ceil(data.total / 12) }, (_, i) => (
              <Link
                to="/"
                search={{ page: i + 1 }}
                aria-current={page === i + 1 ? "page" : undefined}
                className={`pagebtn ${page === i + 1 ? "on" : ""}`}
                key={i}
              >
                {i + 1}
              </Link>
            ))}
          </nav>
        )}
        <Newsletter />
      </div>
    </>
  );
}
