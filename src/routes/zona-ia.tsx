import { createFileRoute } from "@tanstack/react-router";
import { AdvisorPage } from "@/components/site/community-pages";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/zona-ia")({
  head: () =>
    pageHead({
      title: "Zona IA | Zona de Autos",
      description: "Asesor con recuperación de fuentes internas publicadas y citas verificables.",
      path: "/zona-ia",
      eligible: false,
    }),
  component: AdvisorPage,
});
