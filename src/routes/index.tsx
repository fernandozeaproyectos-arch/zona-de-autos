import { homeHead } from "@/features/seo/head";
import { EditorialHome } from "@/components/site/editorial-home";
import { getHomepage } from "@/features/magazine/functions";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  loader: () => getHomepage(),
  head: ({ loaderData }) => homeHead(loaderData, loaderData?.seoContext),
  component: Index,
});

function Index() {
  return <EditorialHome data={Route.useLoaderData()} />;
}
