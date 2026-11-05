import { createFileRoute } from "@tanstack/react-router";
import { PrivacyPage } from "@/components/site/business-pages";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/privacidad")({
  head: () =>
    pageHead({
      title: "Privacidad | Zona de Autos",
      description: "Elige la medición opcional y conoce los permisos separados del sitio.",
      path: "/privacidad",
      eligible: false,
    }),
  component: PrivacyPage,
});
