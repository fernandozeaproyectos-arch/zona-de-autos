import { createFileRoute } from "@tanstack/react-router";
import { SearchPage } from "@/components/site/tool-pages";
import { getSearch } from "@/features/tools/functions";
import { pickQuery } from "@/features/tools/model";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/buscar")({
  validateSearch: (raw) => pickQuery(raw, ["q", "type", "page"]),
  loaderDeps: ({ search }) => ({ raw: search }),
  loader: ({ deps }) => getSearch({ data: deps.raw }),
  head: () =>
    pageHead({
      title: "Buscar artículos y vehículos | Zona de Autos",
      description: "Consulta artículos publicados y fichas verificables.",
      path: "/buscar",
      eligible: false,
    }),
  component: SearchRoute,
});
function SearchRoute() {
  return <SearchPage data={Route.useLoaderData()} />;
}
