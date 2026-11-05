import { listingHead } from "@/features/seo/head";
import { createFileRoute, notFound, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import { getListing } from "@/features/magazine/functions";
import { ArticleListing, SectionMissing } from "@/components/site/article-listing";
export const Route = createFileRoute("/secciones/$slug")({
  validateSearch: z.object({ page: z.coerce.number().int().min(1).max(1000).catch(1) }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ params, deps }) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug) || params.slug.length > 180)
      throw notFound();
    const listing = await getListing({ data: { category: params.slug, page: deps.page } });
    if (!listing.found && listing.status === "ready") throw notFound();
    if (deps.page > 1 && listing.status === "ready" && !listing.articles.length) throw notFound();
    return listing;
  },
  head: ({ loaderData }) => listingHead(loaderData, loaderData?.seoContext),
  component: CategoryPage,
  notFoundComponent: SectionMissing,
});

function CategoryPage() {
  return <ArticleListing listing={Route.useLoaderData()} />;
}
