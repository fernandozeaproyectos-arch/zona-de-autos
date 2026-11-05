import { createServerFn } from "@tanstack/react-start";
export const getCommercial = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  setResponseHeader("X-Robots-Tag", "noindex, follow");
  try {
    const { getCmsPool } = await import("../cms/database.server");
    const { publicBusiness } = await import("./service.server");
    return { config: await publicBusiness(getCmsPool()), error: "" };
  } catch {
    setResponseStatus(503);
    return {
      config: null,
      error: "No se pudo consultar la disponibilidad comercial. Intenta más tarde.",
    };
  }
});
