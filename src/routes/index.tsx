import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getArticles } from "@/portal/functions";
import { Carousel, NewsCards, Newsletter } from "@/portal/news";
import { headMeta } from "@/portal/model";
const options = (page: number) =>
  queryOptions({ queryKey: ["news", page], queryFn: () => getArticles({ data: { page } }) });
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>) => ({
    page: Math.max(1, Math.min(10000, Number(s["page"]) || 1)),
  }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(options(deps["page"])),
  head: ({ loaderData }) =>
    headMeta(
      "Noticias automotrices de Latinoamérica",
      "Lanzamientos, tecnología y novedades del automóvil desde las fuentes originales.",
      loaderData?.articles[0]?.image_path || undefined,
    ),
  component: Home,
});
function Home() {
  const { page } = Route.useSearch();
  const { data } = useSuspenseQuery(options(page));
  return (
    <>
      <Carousel articles={data.articles} />
      <div className="masthead">
        <span className="tag">Número 001 · Noviembre 2026</span>
        <span className="edition">Energía · Precisión · Sin relleno</span>
      </div>
      <div className="page">
        <div className="section-h">
          <h2>Últimas noticias</h2>
          <span className="meta">{data.total} notas · actualizadas</span>
        </div>
        <div className="latest-layout">
          <NewsCards articles={data.articles} />
          <aside className="rail">
            <h3>Otras noticias</h3>
            <ol className="rail-list">
              {data.articles.slice(0, 10).map((a, i) => (
                <li className="rail-item" key={a.id}>
                  <Link to="/news/$slug" params={{ slug: a.slug }}>
                    <span className="rail-num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="rail-title">{a.title_es}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </aside>
        </div>
        {data.total > 12 && (
          <nav className="pagination" aria-label="Paginación">
            {Array.from({ length: Math.ceil(data.total / 12) }, (_, i) => (
              <Link
                to="/"
                search={{ page: i + 1 }}
                className={`pagebtn ${page === i + 1 ? "on" : ""}`}
                key={i}
              >
                {i + 1}
              </Link>
            ))}
          </nav>
        )}
        <section className="launches">
          <div className="section-h">
            <h2>Lanzamientos destacados</h2>
            <span className="meta">{data.articles.length} artículos recientes</span>
          </div>
          <div className="launch-scroll">
            {data.articles.slice(0, 8).map((a) => (
              <Link className="launch-card" key={a.id} to="/news/$slug" params={{ slug: a.slug }}>
                <img src={a.image_path || ""} alt={a.title_es} loading="lazy" />
                <div className="launch-body">
                  <h4>{a.title_es}</h4>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <Newsletter />
      </div>
    </>
  );
}
