import { articleSlug, paragraphs, type Article } from "./model";
export const siteOrigin = "https://zonadeautos.com";
export const publisherId = `${siteOrigin}/#organization`;
export const publisher = {
  "@type": "NewsMediaOrganization",
  "@id": publisherId,
  name: "Zona de Autos",
  alternateName: "ZonaDeAutos.com",
  url: siteOrigin,
  logo: { "@type": "ImageObject", url: `${siteOrigin}/descarga.png` },
  publishingPrinciples: `${siteOrigin}/acerca-de`,
};
export const siteSchema = {
  "@context": "https://schema.org",
  "@graph": [
    publisher,
    {
      "@type": "WebSite",
      "@id": `${siteOrigin}/#website`,
      url: siteOrigin,
      name: "Zona de Autos",
      inLanguage: "es-MX",
      publisher: { "@id": publisherId },
    },
  ],
};
export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
export function articleSchema(a: Article) {
  const url = `${siteOrigin}/news/${articleSlug(a)}`;
  const published = a.fetched_at || a.published_at;
  const modified = Math.max(published || 0, a.updated_at || 0);
  const image = a.image_path || a.image_url;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        "@id": `${url}#article`,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        headline: a.title_es,
        description: a.summary_es,
        inLanguage: "es-MX",
        ...(image?.startsWith("https://") ? { image: [image] } : {}),
        ...(published ? { datePublished: new Date(published * 1000).toISOString() } : {}),
        ...(modified ? { dateModified: new Date(modified * 1000).toISOString() } : {}),
        ...(a.source_name ? { author: { "@type": "Organization", name: a.source_name } } : {}),
        publisher: { "@id": publisherId },
        citation: {
          "@type": "CreativeWork",
          url: a.url,
          ...(a.published_at
            ? { datePublished: new Date(a.published_at * 1000).toISOString() }
            : {}),
        },
        wordCount: paragraphs(a).join(" ").split(/\s+/).filter(Boolean).length,
        isAccessibleForFree: true,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: siteOrigin },
          { "@type": "ListItem", position: 2, name: a.title_es, item: url },
        ],
      },
    ],
  };
}
