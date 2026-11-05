import { vehicleIdFromPath } from "@/features/vehicles/model";
import { vehicleHead, pageHead } from "@/features/seo/head";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getVehicle } from "@/features/vehicles/functions";
import { VehiclePage, VehicleMissing, VehicleUnavailable } from "@/components/site/vehicle-page";
export const Route = createFileRoute("/vehiculos/$id")({
  loader: async ({ params }) => {
    const id = vehicleIdFromPath(params.id);
    if (!id) throw notFound();
    const data = await getVehicle({ data: { id } });
    if (data.status === "not_found") throw notFound();
    if (data.status === "found" && data.vehicle.path !== `/vehiculos/${params.id}`)
      throw redirect({ href: data.vehicle.path!, statusCode: 301 });
    return data;
  },
  head: ({ loaderData }) =>
    loaderData?.status === "found"
      ? vehicleHead(
          loaderData.vehicle,
          loaderData.children.length,
          loaderData.media,
          loaderData.seoContext,
        )
      : pageHead({
          title: "Ficha no disponible | Zona de Autos",
          description: "Esta ficha no está disponible.",
          path: "/vehiculos",
          eligible: false,
        }),
  component: VehicleDetailRoute,
  notFoundComponent: VehicleMissing,
});

function VehicleDetailRoute() {
  const data = Route.useLoaderData();
  return data.status === "found" ? <VehiclePage data={data} /> : <VehicleUnavailable />;
}
