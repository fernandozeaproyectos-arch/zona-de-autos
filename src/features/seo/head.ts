import type { PublicArticle, ArticleListing, HomepageData } from "../magazine/model";
import type { PublishedVehicle } from "../vehicles/visibility.server";
import {
  absoluteUrl,
  closedSeo,
  listingPath,
  serializeJsonLd,
  type SeoContext,
  type SeoMetadata,
} from "./model.ts";
export function pageHead(input: {
  context?: SeoContext | undefined;
  title: string;
  description: string;
  path: string;
  eligible: boolean;
  image?: { url: string; alt: string } | null;
  type?: "article" | "website";
  graph?: unknown[];
}) {
  const context = input.context ?? closedSeo,
    url = absoluteUrl(context, input.path),
    index = context.indexingEnabled && input.eligible;
  const meta = [
    { title: input.title },
    { name: "description", content: input.description },
    {
      name: "robots",
      content: index ? "index, follow, max-image-preview:large" : "noindex, follow",
    },
    { property: "og:title", content: input.title },
    { property: "og:description", content: input.description },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:site_name", content: "Zona de Autos" },
    { property: "og:locale", content: "es_MX" },
    { name: "twitter:card", content: input.image ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: input.title },
    { name: "twitter:description", content: input.description },
    ...(url ? [{ property: "og:url", content: url }] : []),
    ...(input.image
      ? [
          { property: "og:image", content: input.image.url },
          { property: "og:image:alt", content: input.image.alt },
          { name: "twitter:image", content: input.image.url },
          { name: "twitter:image:alt", content: input.image.alt },
        ]
      : []),
  ];
  return {
    meta,
    links: url ? [{ rel: "canonical", href: url }] : [],
    scripts:
      url && input.eligible && input.graph?.length
        ? [
            {
              type: "application/ld+json",
              children: serializeJsonLd({
                "@context": "https://schema.org",
                "@graph": input.graph,
              }),
            },
          ]
        : [],
  };
}
export function organization(context: SeoContext) {
  return {
    "@type": "Organization",
    "@id": `${context.siteUrl}#organization`,
    name: "Zona de Autos",
    url: context.siteUrl,
  };
}
export function breadcrumbs(context: SeoContext, items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(context, item.path),
    })),
  };
}
export function articleHead(article: PublicArticle, context: SeoContext = closedSeo) {
  const path = `/articulos/${article.slug}`,
    url = absoluteUrl(context, path),
    image = article.socialImage ?? article.cover,
    metadata = article.seo;
  const eligible = article.indexable !== false && !metadata?.excludeFromIndex;
  const graph = [
    organization(context),
    {
      "@type": ["noticia", "reportaje"].includes(article.format) ? "NewsArticle" : "Article",
      "@id": `${url}#article`,
      headline: article.title,
      description: article.excerpt,
      url,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      datePublished: article.publishedAt,
      dateModified: article.modifiedAt ?? article.publishedAt,
      author: { "@type": "Person", name: article.author.name },
      publisher: { "@id": `${context.siteUrl}#organization` },
      inLanguage: "es",
      articleSection: article.category.name,
      ...(image ? { image: [image.url] } : {}),
      ...(article.sponsor
        ? { sponsor: { "@type": "Organization", name: article.sponsor.name } }
        : {}),
      ...(article.vehicles?.length
        ? {
            about: article.vehicles.map((v) => ({
              "@type": "Thing",
              name: v.name,
              url: absoluteUrl(context, v.path ?? `/vehiculos/${v.id}`),
            })),
          }
        : {}),
    },
    breadcrumbs(context, [
      { name: "Inicio", path: "/" },
      { name: article.category.name, path: `/secciones/${article.category.slug}` },
      { name: article.title, path },
    ]),
  ];
  const head = pageHead({
    context,
    title: `${metadata?.title || article.title} | Zona de Autos`,
    description: metadata?.description || article.excerpt,
    path,
    eligible,
    image,
    type: "article",
    graph,
  });
  head.meta.push(
    { property: "article:published_time", content: article.publishedAt },
    { property: "article:modified_time", content: article.modifiedAt ?? article.publishedAt },
  );
  return head;
}
export function homeHead(data: HomepageData | undefined, context = closedSeo) {
  const eligible = data?.status === "ready" && data.sections.some((s) => s.articles.length > 0);
  return pageHead({
    context,
    title: "Zona de Autos",
    description:
      "Actualidad, lanzamientos, tecnología, comparativas y guías del mundo del automóvil.",
    path: "/",
    eligible,
    graph: [
      organization(context),
      {
        "@type": "WebSite",
        "@id": `${context.siteUrl}#website`,
        name: "Zona de Autos",
        url: context.siteUrl,
        inLanguage: "es",
      },
    ],
  });
}
export function listingHead(data: ArticleListing | undefined, context = closedSeo) {
  const title = data?.title ?? "Publicaciones",
    page = data?.page ?? 1,
    path = listingPath(data?.category ?? null, page);
  return pageHead({
    context,
    title: `${title}${page > 1 ? ` · Página ${page}` : ""} | Zona de Autos`,
    description: `Publicaciones de ${title} en Zona de Autos${page > 1 ? `, página ${page}` : ""}.`,
    path,
    eligible: data?.status === "ready" && !!data.articles.length,
    graph: [
      breadcrumbs(context, [
        { name: "Inicio", path: "/" },
        { name: title, path },
      ]),
    ],
  });
}
export function vehicleEligible(vehicle: PublishedVehicle, childrenCount: number) {
  const d = vehicle.document;
  return (
    !d.seo?.excludeFromIndex &&
    (d.summary.trim().length >= 80 ||
      d.specifications.filter((s) => s.value !== null).length >= 3 ||
      d.equipment.filter((e) => e.status !== "unknown").length >= 3 ||
      d.prices.some((p) => p.amountMinor !== null) ||
      childrenCount > 0)
  );
}
export function vehicleHead(
  vehicle: PublishedVehicle,
  childrenCount: number,
  media: { id: string; url: string; alt: string }[],
  context = closedSeo,
) {
  const d = vehicle.document,
    path = vehicle.path ?? `/vehiculos/${vehicle.id}`,
    image = media.find((m) => m.id === d.seo?.socialMediaId) ?? media[0] ?? null,
    eligible = vehicleEligible(vehicle, childrenCount);
  const title = d.seo?.title || d.name,
    description =
      d.seo?.description ||
      d.summary ||
      `Ficha documentada de ${d.name}: especificaciones, versiones y fuentes.`;
  return pageHead({
    context,
    title: `${title} | Zona de Autos`,
    description,
    path,
    eligible,
    image,
    graph: [
      {
        "@type": "WebPage",
        name: d.name,
        url: absoluteUrl(context, path),
        dateModified: vehicle.updatedAt,
        inLanguage: "es",
        mainEntity: { "@type": vehicle.kind === "brand" ? "Brand" : "Vehicle", name: d.name },
      },
      breadcrumbs(context, [
        { name: "Inicio", path: "/" },
        { name: "Marcas y modelos", path: "/vehiculos" },
        ...vehicle.parents.map((p) => ({ name: p.name, path: p.path ?? `/vehiculos/${p.id}` })),
        { name: d.name, path },
      ]),
    ],
  });
}
