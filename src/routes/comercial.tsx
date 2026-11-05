import { createFileRoute } from "@tanstack/react-router";
import { CommercialPage } from "@/components/site/business-pages";
import { getCommercial } from "@/features/business/functions";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/comercial")({
  loader: () => getCommercial(),
  head: () =>
    pageHead({
      title: "Información comercial | Zona de Autos",
      description:
        "Publicidad identificada, independencia editorial y consultas comerciales con consentimiento.",
      path: "/comercial",
      eligible: false,
    }),
  component: CommercialRoute,
});
function CommercialRoute() {
  return <CommercialPage data={Route.useLoaderData()} />;
}
