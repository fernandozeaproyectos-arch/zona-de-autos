import { createFileRoute } from "@tanstack/react-router";
import { CmsPanel } from "@/components/cms/cms-panel";
export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Centro editorial | Zona de Autos" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CmsPanel,
});
