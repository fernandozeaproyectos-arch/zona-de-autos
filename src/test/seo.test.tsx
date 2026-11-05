import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { seoConfiguration } from "../features/seo/config.server";
import { normalizePublicPath, serializeJsonLd } from "../features/seo/model";
import { articleHead, homeHead, listingHead, vehicleEligible } from "../features/seo/head";
import { mediaDimensionsSchema } from "../features/seo/media";
import { ResponsiveImage } from "../components/content/responsive-image";
import { emptyHomepage, type PublicArticle, type PublicMedia } from "../features/magazine/model";
import { vehicleIdFromPath, vehiclePath } from "../features/vehicles/model";
const context = { siteUrl: "https://zonadeautos.example.test", indexingEnabled: true };
const article: PublicArticle = {
  id: "fixture",
  slug: "historia-documentada",
  title: "Historia editorial de prueba",
  excerpt: "Resumen de prueba con contenido comprobado en un esquema aislado.",
  format: "noticia",
  publishedAt: "2026-01-01T10:00:00Z",
  modifiedAt: "2026-02-01T10:00:00Z",
  author: { name: "Autor fixture", bio: "" },
  category: { name: "Noticias", slug: "noticias" },
  tags: [],
  blocks: [{ type: "paragraph", text: "Contenido de prueba" }],
  keyPoints: [],
  sponsor: null,
  cover: null,
  media: [],
  sources: [],
  readingMinutes: 1,
  indexable: true,
};
const metadata = (head: ReturnType<typeof homeHead>, name: string) =>
  head.meta.find((m) => m.name === name)?.content;
afterEach(cleanup);
describe("closed indexing policy and canonical metadata", () => {
  it.each([undefined, "development", "staging"])(
    "keeps %s closed even with an opt-in",
    (appEnv) => {
      expect(
        seoConfiguration({
          APP_ENV: appEnv,
          SEO_SITE_URL: context.siteUrl,
          SEO_INDEXING_ENABLED: "true",
        }).indexingEnabled,
      ).toBe(false);
    },
  );
  it("requires production, exact opt-in and a valid configured origin", () => {
    expect(
      seoConfiguration({
        APP_ENV: "production",
        SEO_SITE_URL: context.siteUrl,
        SEO_INDEXING_ENABLED: "true",
      }),
    ).toEqual(context);
    expect(
      seoConfiguration({ APP_ENV: "production", SEO_SITE_URL: context.siteUrl }).indexingEnabled,
    ).toBe(false);
  });
  it.each([
    "http://zonadeautos.com",
    "https://a:b@zonadeautos.com",
    "https://zonadeautos.com/path",
    "https://zonadeautos.com?key=value",
    "https://localhost",
    "https://127.0.0.1",
    "https://zonadeautos.com:444",
  ])("rejects unsafe/ambiguous origin %s", (origin) => {
    expect(
      seoConfiguration({
        APP_ENV: "production",
        SEO_SITE_URL: origin,
        SEO_INDEXING_ENABLED: "true",
      }).indexingEnabled,
    ).toBe(false);
  });
  it.each([
    ["/articulos/?page=1&utm_source=x", "/articulos"],
    ["/articulos?page=02&gclid=x", "/articulos?page=2"],
    ["/secciones/noticias?page=2&page=3", "/secciones/noticias"],
    ["/articulos/%68istoria?utm_source=x", "/articulos/historia"],
    ["/?q=x", "/"],
  ])("normalizes %s", (path, expected) => {
    expect(normalizePublicPath(new URL(path, context.siteUrl))).toBe(expected);
  });
  it("never normalizes private RPC/API routes or unknown paths", () => {
    expect(normalizePublicPath(new URL("/api/cms?secret=x", context.siteUrl))).toBe(null);
    expect(normalizePublicPath(new URL("/unknown", context.siteUrl))).toBe(null);
  });
  it("gives pagination its own canonical and excludes empty pages", () => {
    const head = listingHead(
      {
        status: "ready",
        title: "Noticias",
        category: "noticias",
        page: 2,
        hasMore: false,
        found: true,
        articles: [article],
      },
      context,
    );
    expect(head.links[0]!.href).toBe(context.siteUrl + "/secciones/noticias?page=2");
    expect(metadata(head, "robots")).toContain("index, follow");
    expect(metadata(homeHead(emptyHomepage("ready"), context), "robots")).toContain("noindex");
  });
  it("uses approved custom metadata, actual dates and appropriate structured data", () => {
    const head = articleHead(
      { ...article, seo: { title: "Título SEO verificado", description: "Descripción editable" } },
      context,
    );
    expect(head.meta[0]!.title).toBe("Título SEO verificado | Zona de Autos");
    expect(head.links[0]!.href).toBe(context.siteUrl + "/articulos/historia-documentada");
    const graph = JSON.parse(head.scripts[0]!.children)["@graph"];
    expect(graph.find((g: Record<string, unknown>) => g["@type"] === "NewsArticle")).toMatchObject({
      headline: article.title,
      datePublished: article.publishedAt,
      dateModified: article.modifiedAt,
    });
    expect(
      graph.find((g: Record<string, unknown>) => g["@type"] === "BreadcrumbList").itemListElement,
    ).toHaveLength(3);
    expect(
      metadata(articleHead({ ...article, seo: { excludeFromIndex: true } }, context), "robots"),
    ).toContain("noindex");
  });
  it("escapes script terminators and JS separators without changing JSON values", () => {
    const payload = { value: '</script><script>alert("fixture")</script>&\u2028\u2029' };
    const encoded = serializeJsonLd(payload);
    expect(encoded).not.toContain("</script>");
    expect(JSON.parse(encoded)).toEqual(payload);
  });
  it("keeps vehicle URLs semantic, unique and resolvable from stable IDs", () => {
    const id = "11111111-1111-4111-8111-111111111111",
      path = vehiclePath([{ slug: "marca" }, { slug: "modelo" }], id);
    expect(path).toBe(`/vehiculos/marca-modelo-${id}`);
    expect(vehicleIdFromPath(path.split("/").at(-1)!)).toBe(id);
    expect(vehicleIdFromPath(id)).toBe(id);
    expect(vehicleIdFromPath("../../" + id)).toBe(null);
  });
});
describe("responsive media without a fake transformation service", () => {
  const image: PublicMedia = {
    id: "image",
    url: "https://media.example.test/original.png",
    alt: "Medio autorizado",
    license: "Fixture",
    attribution: "Fixture",
    mimeType: "image/png",
    width: 1200,
    height: 750,
    responsiveVariants: [
      {
        url: "https://media.example.test/small.webp",
        width: 640,
        height: 400,
        mimeType: "image/webp",
      },
    ],
  };
  it("rejects incomplete dimensions, wrong aspect ratio and duplicate width/format", () => {
    expect(mediaDimensionsSchema.safeParse({ width: 1200 }).success).toBe(false);
    expect(
      mediaDimensionsSchema.safeParse({
        width: 1200,
        height: 750,
        responsiveVariants: [{ ...image.responsiveVariants![0], height: 600 }],
      }).success,
    ).toBe(false);
    expect(
      mediaDimensionsSchema.safeParse({
        width: 1200,
        height: 750,
        responsiveVariants: [image.responsiveVariants![0], image.responsiveVariants![0]],
      }).success,
    ).toBe(false);
  });
  it("reserves dimensions and exposes authorized modern sources with lazy loading", () => {
    const { container } = render(<ResponsiveImage asset={image} />);
    expect(container.querySelector("source")!.getAttribute("type")).toBe("image/webp");
    expect(container.querySelector("img")!.getAttribute("loading")).toBe("lazy");
    expect(container.querySelector("img")!.getAttribute("width")).toBe("1200");
  });
  it("loads the critical image eagerly while preserving alt text", () => {
    const { container } = render(<ResponsiveImage asset={image} priority />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("fetchpriority")).toBe("high");
    expect(img.alt).toBe(image.alt);
  });
});
