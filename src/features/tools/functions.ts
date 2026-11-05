import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
const query = z
  .record(z.unknown())
  .refine((v) => Object.keys(v).length <= 32, "Demasiados parámetros.");
export const getSearch = createServerFn({ method: "GET" })
  .validator(query)
  .handler(async ({ data }) => {
    const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, follow");
    const { searchPublic } = await import("./search.server");
    const result = await searchPublic(data);
    if (result.status === "invalid") setResponseStatus(400);
    if (result.status === "unavailable") setResponseStatus(503);
    return result;
  });
export const getComparison = createServerFn({ method: "GET" })
  .validator(query)
  .handler(async ({ data }) => {
    const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, follow");
    const { publicComparison } = await import("./search.server");
    const result = await publicComparison(data);
    if (result.status === "invalid") setResponseStatus(400);
    if (result.status === "unavailable") setResponseStatus(503);
    return result;
  });
export const getCalculator = createServerFn({ method: "GET" })
  .validator(query)
  .handler(async ({ data }) => {
    const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, follow");
    const { calculatorResult } = await import("./calculations.ts");
    const result = calculatorResult(data);
    if (result.errors.length) setResponseStatus(400);
    return result;
  });
