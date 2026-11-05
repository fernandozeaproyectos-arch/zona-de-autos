import { pageHead } from "@/features/seo/head";
import { createFileRoute } from "@tanstack/react-router";
import { getVehicles } from "@/features/vehicles/functions";
import { VehicleCatalog } from "@/components/site/vehicle-page";
export const Route = createFileRoute("/vehiculos/")({
  loader: () => getVehicles(),
  head: ({ loaderData }) =>
    pageHead({
      context: loaderData?.seoContext,
      title: "Marcas y modelos | Zona de Autos",
      description: "Fichas documentadas de marcas, modelos, generaciones y versiones.",
      path: "/vehiculos",
      eligible: loaderData?.status === "ready" && loaderData.hasIndexableContent,
    }),
  component: VehicleCatalogRoute,
});

function VehicleCatalogRoute() {
  return <VehicleCatalog data={Route.useLoaderData()} />;
}
