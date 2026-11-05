import { createServerFn } from "@tanstack/react-start";
export const getCommunity = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  setResponseHeader("X-Robots-Tag", "noindex, follow");
  try {
    const { getCmsPool } = await import("../cms/database.server");
    const { listPolls } = await import("./service.server");
    return { polls: await listPolls(getCmsPool()), error: "" };
  } catch {
    setResponseStatus(503);
    return { polls: [], error: "No se pudieron consultar las encuestas. Intenta más tarde." };
  }
});
