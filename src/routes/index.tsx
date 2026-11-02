import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Zona de Autos" },
      { name: "description", content: "Zona de Autos" },
      { property: "og:title", content: "Zona de Autos" },
      { property: "og:description", content: "Zona de Autos" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <div className="min-h-screen bg-background" />;
}
