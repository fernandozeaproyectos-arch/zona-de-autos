import { createFileRoute } from "@tanstack/react-router";
import { ComparisonPage } from "@/components/site/tool-pages";
import { getComparison, getSearch } from "@/features/tools/functions";
import { pickQuery } from "@/features/tools/model";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/comparador")({
  validateSearch: (raw) => pickQuery(raw, ["ids", "country", "year", "currency", "q"]),
  loaderDeps: ({ search }) => ({ raw: search }),
  loader: async ({ deps }) => {
    const comparison = await getComparison({ data: deps.raw });
    const search = comparison.input?.q
      ? await getSearch({ data: { q: comparison.input.q, type: "variants" } })
      : null;
    return { comparison, search };
  },
  head: () =>
    pageHead({
      title: "Comparador de vehículos | Zona de Autos",
      description: "Contrasta versiones y datos documentados.",
      path: "/comparador",
      eligible: false,
    }),
  component: ComparisonRoute,
});
function ComparisonRoute() {
  const data = Route.useLoaderData();
  return <ComparisonPage data={data.comparison} search={data.search} />;
}
