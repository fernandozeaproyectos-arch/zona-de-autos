import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const getVehicles = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  const { publicVehicleCatalog } = await import("./public.server");
  const result = await publicVehicleCatalog();
  if (result.status === "unavailable") setResponseStatus(503);
  const { seoConfiguration } = await import("../seo/config.server.ts");
  const seoContext = seoConfiguration();
  setResponseHeader(
    "X-Robots-Tag",
    seoContext.indexingEnabled && result.status === "ready" && result.hasIndexableContent
      ? "index, follow"
      : "noindex, follow",
  );
  return { ...result, seoContext };
});
export const getVehicle = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { publicVehicleById } = await import("./public.server");
    const result = await publicVehicleById(data.id);
    if (result.status === "unavailable") setResponseStatus(503);
    const { seoConfiguration } = await import("../seo/config.server.ts");
    const seoContext = seoConfiguration();
    const { vehicleEligible } = await import("../seo/head.ts");
    setResponseHeader(
      "X-Robots-Tag",
      seoContext.indexingEnabled &&
        result.status === "found" &&
        vehicleEligible(result.vehicle, result.children.length)
        ? "index, follow"
        : "noindex, follow",
    );
    return { ...result, seoContext };
  });
