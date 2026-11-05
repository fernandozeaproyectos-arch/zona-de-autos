import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
const slug = z
  .string()
  .max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const getHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  const { publicHomepage } = await import("./public.server");
  const result = await publicHomepage();
  if (result.status === "unavailable") {
    const { setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseStatus(503);
  }
  const { seoConfiguration } = await import("../seo/config.server.ts");
  const seoContext = seoConfiguration();
  setResponseHeader(
    "X-Robots-Tag",
    seoContext.indexingEnabled &&
      result.status === "ready" &&
      result.sections.some((s) => s.articles.length)
      ? "index, follow"
      : "noindex, follow",
  );
  return { ...result, seoContext };
});
export const getArticle = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug }))
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { publicArticleBySlug } = await import("./public.server");
    const result = await publicArticleBySlug(data.slug);
    if (result.status === "unavailable") {
      const { setResponseStatus } = await import("@tanstack/react-start/server");
      setResponseStatus(503);
    }
    const { seoConfiguration } = await import("../seo/config.server.ts");
    const seoContext = seoConfiguration();
    setResponseHeader(
      "X-Robots-Tag",
      seoContext.indexingEnabled && result.status === "found" && result.article.indexable !== false
        ? "index, follow"
        : "noindex, follow",
    );
    return { ...result, seoContext };
  });
export const getListing = createServerFn({ method: "GET" })
  .inputValidator(z.object({ category: slug.nullable(), page: z.number().int().min(1).max(1000) }))
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { publicListing } = await import("./public.server");
    const result = await publicListing(data.category, data.page);
    if (result.status === "unavailable") {
      const { setResponseStatus } = await import("@tanstack/react-start/server");
      setResponseStatus(503);
    }
    const { seoConfiguration } = await import("../seo/config.server.ts");
    const seoContext = seoConfiguration();
    setResponseHeader(
      "X-Robots-Tag",
      seoContext.indexingEnabled && result.status === "ready" && result.articles.length > 0
        ? "index, follow"
        : "noindex, follow",
    );
    return { ...result, seoContext };
  });
