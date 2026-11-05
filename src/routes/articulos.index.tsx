import { listingHead } from "@/features/seo/head";
import { createFileRoute, notFound, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import { getListing } from "@/features/magazine/functions";
import { ArticleListing } from "@/components/site/article-listing";
export const Route = createFileRoute("/articulos/")({
  validateSearch: z.object({ page: z.coerce.number().int().min(1).max(1000).catch(1) }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ deps }) => {
    const data = await getListing({ data: { category: null, page: deps.page } });
    if (deps.page > 1 && data.status === "ready" && !data.articles.length) throw notFound();
    return data;
  },
  head: ({ loaderData }) => listingHead(loaderData, loaderData?.seoContext),
  component: AllArticlesPage,
});

function AllArticlesPage() {
  return <ArticleListing listing={Route.useLoaderData()} />;
}
