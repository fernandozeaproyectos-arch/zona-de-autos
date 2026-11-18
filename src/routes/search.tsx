import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getArticles } from "@/portal/functions";
import { NewsCards } from "@/portal/news";
import { headMeta } from "@/portal/model";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
const options = (q: string) =>
  queryOptions({
    queryKey: ["search", q],
    queryFn: () =>
      q ? getArticles({ data: { q } }) : Promise.resolve({ articles: [], total: 0, page: 1 }),
  });
export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>) => ({ q: String(s["q"] || "").slice(0, 200) }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(options(deps["q"])),
  head: () =>
    headMeta(
      "Buscar noticias",
      "Busca en el archivo de noticias de ZonaDeAutos.com.",
      undefined,
      "website",
      undefined,
      true,
    ),
  component: () => {
    const { q } = Route.useSearch();
    const { data } = useSuspenseQuery(options(q));
    return (
      <div className="page">
        <div className="pagehead">
          <p className="kicker-sm">Resultados · {data.total}</p>
          <h1>{q ? `Búsqueda: “${q}”` : "Buscar"}</h1>
        </div>
        <form className="search-page" action="/search">
          <input
            name="q"
            aria-label="Buscar en el archivo"
            defaultValue={q}
            placeholder="Buscar noticias…"
            maxLength={200}
          />
          <Button aria-label="Buscar" type="submit">
            <Search />
          </Button>
        </form>
        {data.articles.length ? (
          <NewsCards articles={data.articles} />
        ) : (
          <div className="empty">
            {q ? "Ninguna noticia coincide con tu búsqueda." : "Buscar en el archivo de noticias."}
          </div>
        )}
      </div>
    );
  },
});
