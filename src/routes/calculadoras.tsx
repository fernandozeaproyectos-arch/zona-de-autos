import { createFileRoute } from "@tanstack/react-router";
import { CalculatorPage } from "@/components/site/tool-pages";
import { getCalculator } from "@/features/tools/functions";
import { calculatorKeys, pickQuery } from "@/features/tools/model";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/calculadoras")({
  validateSearch: (raw) => pickQuery(raw, calculatorKeys),
  loaderDeps: ({ search }) => ({ raw: search }),
  loader: ({ deps }) => getCalculator({ data: deps.raw }),
  head: () =>
    pageHead({
      title: "Calculadoras de financiamiento y propiedad | Zona de Autos",
      description: "Escenarios con supuestos explícitos y cálculos transparentes.",
      path: "/calculadoras",
      eligible: false,
    }),
  component: CalculatorRoute,
});
function CalculatorRoute() {
  const data = Route.useLoaderData();
  return <CalculatorPage key={JSON.stringify(data.values)} data={data} />;
}
