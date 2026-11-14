import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getArticles } from "@/portal/functions";
import { headMeta } from "@/portal/model";
export const Route = createFileRoute("/noticia/$id")({
  loader: async ({ params }) => {
    const id = Number(params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw notFound();
    const { articles } = await getArticles({ data: { id } });
    if (!articles[0]) throw notFound();
    throw redirect({ to: "/news/$slug", params: { slug: articles[0].slug }, statusCode: 301 });
  },
  head: () => headMeta("Noticia", "Noticia de ZonaDeAutos.com."),
});
