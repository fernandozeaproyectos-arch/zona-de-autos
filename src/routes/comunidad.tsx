import { createFileRoute } from "@tanstack/react-router";
import { CommunityPage } from "@/components/site/community-pages";
import { getCommunity } from "@/features/community/functions";
import { pageHead } from "@/features/seo/head";
export const Route = createFileRoute("/comunidad")({
  loader: () => getCommunity(),
  head: () =>
    pageHead({
      title: "Comunidad | Zona de Autos",
      description: "Encuestas editoriales, favoritos voluntarios y controles de privacidad.",
      path: "/comunidad",
      eligible: false,
    }),
  component: CommunityRoute,
});
function CommunityRoute() {
  const d = Route.useLoaderData();
  return <CommunityPage polls={d.polls} error={d.error} />;
}
