import { createFileRoute } from "@tanstack/react-router";
import { headMeta } from "@/portal/model";
import { Editorial } from "@/portal/editorial";
export const Route = createFileRoute("/panel")({
  head: () => ({
    ...headMeta("Panel editorial", "Administración editorial de ZonaDeAutos.com."),
    meta: [
      ...headMeta("Panel editorial", "Administración editorial de ZonaDeAutos.com.").meta,
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Editorial,
});
