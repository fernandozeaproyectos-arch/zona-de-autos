import * as cms from "../../src/features/cms/service.server.ts";
import { approveQualityFixture } from "./quality-fixture.mjs";
export async function seoFixture(db, admin, writer) {
  if (!new URL(db.options.connectionString).pathname.endsWith("_test"))
    throw new Error("SEO fixtures require isolated _test database");
  await cms.addReference(db, admin, "source", {
    title: "Fuente original de prueba SEO",
    url: "https://source.example.test/seo",
    license: "Fixture original autorizada solo para pruebas aisladas",
    verified: true,
  });
  await cms.addReference(db, admin, "media", {
    url: "https://media.example.test/seo-large.png",
    alt: "Ilustración sintética aislada SEO",
    license: "Fixture original autorizada solo para pruebas aisladas",
    attribution: "Equipo de prueba aislada",
    mimeType: "image/png",
    width: 1600,
    height: 1000,
    responsiveVariants: [
      {
        url: "https://media.example.test/seo-small.png",
        width: 640,
        height: 400,
        mimeType: "image/png",
      },
      {
        url: "https://media.example.test/seo-medium.png",
        width: 960,
        height: 600,
        mimeType: "image/png",
      },
    ],
  });
  const refs = await cms.references(db, admin),
    source = refs.sources.find((s) => s.url.includes("source.example.test/seo")),
    media = refs.media.find((m) => m.url.includes("seo-large.png"));
  const author = refs.authors.find((a) => a.user_id === writer.id),
    category = refs.terms.find((t) => t.slug === "noticias");
  const document = (slug, patch = {}) => ({
    title: `Documento aislado ${slug}`,
    slug,
    excerpt: `Resumen original de prueba aislada para ${slug}. No representa una noticia de producción.`,
    authorId: author.id,
    categoryId: category.id,
    tagIds: [],
    sourceIds: [source.id],
    blocks: [
      {
        type: "paragraph",
        text: `Contenido original de prueba aislada para ${slug}, sin afirmaciones comerciales.`,
      },
    ],
    coverMediaId: media.id,
    ...patch,
  });
  const create = (slug, patch = {}) => cms.createArticle(db, writer, document(slug, patch));
  const publish = async (id, reviewer = admin) => {
    let a = await cms.articleDetail(db, reviewer, id);
    if (a.state === "draft") {
      await cms.transition(db, reviewer, id, a.lock_version, "requires_verification");
      a = await cms.articleDetail(db, reviewer, id);
    }
    await approveQualityFixture(db, reviewer, id);
    a = await cms.articleDetail(db, reviewer, id);
    await cms.transition(db, reviewer, id, a.lock_version, "approved");
    a = await cms.articleDetail(db, reviewer, id);
    await cms.transition(db, reviewer, id, a.lock_version, "published");
  };
  return { refs, source, media, document, create, publish };
}
