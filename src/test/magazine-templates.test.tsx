import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, it, expect } from "vitest";
import { ArticlePage } from "@/components/site/article-page";
import { EditorialHome } from "@/components/site/editorial-home";
import { emptyHomepage, type PublicArticle } from "@/features/magazine/model";
import { articleFormats, documentSchema } from "@/features/cms/model";
const fixture: PublicArticle = {
  id: "fixture",
  slug: "fixture",
  title: "Fixture de lectura",
  excerpt: "Resumen de una prueba aislada.",
  format: "noticia",
  publishedAt: "2026-11-03T12:00:00Z",
  author: { name: "Autor de prueba", bio: "Biografía de prueba" },
  category: { name: "Noticias", slug: "noticias" },
  tags: [],
  blocks: [{ type: "paragraph", text: "<script>fixture()</script>" }],
  keyPoints: ["Punto clave de prueba"],
  sponsor: null,
  cover: null,
  media: [],
  sources: [{ title: "Fuente de prueba", url: "https://example.com" }],
  readingMinutes: 1,
};
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
  localStorage.clear();
});
describe("Magazine publication templates", () => {
  it.each(articleFormats)("renders %s without executing body markup", (format) => {
    const article = {
      ...fixture,
      format,
      ...(format === "patrocinado"
        ? { sponsor: { name: "Patrocinador de prueba", url: "https://example.com/sponsor" } }
        : {}),
    };
    const { container } = render(<ArticlePage article={article} />);
    expect(screen.getByRole("heading", { level: 1, name: fixture.title })).toBeInTheDocument();
    expect(screen.getByText("<script>fixture()</script>")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    if (format === "patrocinado") {
      expect(container.querySelector(".sponsor-disclosure")).toHaveTextContent(
        "Patrocinador de prueba",
      );
      expect(screen.getByRole("link", { name: "Conocer al patrocinador" })).toHaveAttribute(
        "rel",
        expect.stringContaining("sponsored"),
      );
    }
  });
  it("uses semantic questions, ordered ranking, steps and a real comparison table", () => {
    const article: PublicArticle = {
      ...fixture,
      format: "comparativa",
      blocks: [
        { type: "qa", question: "Pregunta de prueba", answer: "Respuesta de prueba" },
        { type: "step", title: "Primer paso", text: "Instrucción de prueba" },
        {
          type: "ranking",
          items: [{ title: "Puesto de prueba", text: "Justificación de prueba" }],
        },
        {
          type: "comparison",
          caption: "Tabla de prueba",
          columns: ["Criterio", "Dato"],
          rows: [["Uno", "Dos"]],
        },
      ],
    };
    const { container } = render(<ArticlePage article={article} />);
    expect(screen.getByRole("heading", { name: "Pregunta de prueba" })).toBeInTheDocument();
    expect(screen.getByLabelText("Paso 1")).toBeInTheDocument();
    expect(container.querySelector("ol.content-ranking")).not.toBeNull();
    expect(screen.getByRole("table", { name: "Tabla de prueba" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  });
  it("shows empty homepage modules without fabricated headlines or active AI tools", () => {
    const { container } = render(<EditorialHome data={emptyHomepage("ready")} />);
    expect(screen.getByRole("heading", { name: /^Últimas noticias/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Selección editorial/ })).toBeInTheDocument();
    expect(container.querySelector(".magazine-card")).toBeNull();
    expect(screen.getByText("Todavía no hay videos publicados.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Conoce Zona IA/ })).toHaveAttribute(
      "href",
      "/zona-ia",
    );
  });
  it("uses the published lead and its licensed cover instead of the conceptual illustration", () => {
    const data = emptyHomepage("ready");
    data.sections.find((section) => section.module.id === "hero")!.articles = [
      {
        ...fixture,
        cover: {
          id: "isolated-cover",
          url: "https://media.example.test/isolated-cover.webp",
          alt: "Ilustración de prueba aislada",
          license: "Original fixture, test only",
          attribution: "Equipo de prueba",
          mimeType: "image/webp",
        },
      },
    ];
    const { container } = render(<EditorialHome data={data} />);
    expect(screen.getByRole("heading", { level: 1, name: fixture.title })).toBeInTheDocument();
    expect(container.querySelector(".hero-cover img")).toHaveAttribute(
      "src",
      "https://media.example.test/isolated-cover.webp",
    );
    expect(container.querySelector(".discovery-illustration")).toBeNull();
    expect(screen.getByText(fixture.author.name)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Leer artículo/ })).toHaveAttribute(
      "href",
      "/articulos/fixture",
    );
  });
  it("rejects inconsistent comparison columns and unsafe sponsor URLs", () => {
    const base = {
      title: "Fixture",
      slug: "fixture",
      excerpt: "",
      authorId: "11111111-1111-4111-8111-111111111111",
      categoryId: "11111111-1111-4111-8111-111111111111",
      tagIds: [],
      sourceIds: [],
      blocks: [],
    };
    expect(
      documentSchema.safeParse({
        ...base,
        blocks: [
          { type: "comparison", caption: "Tabla", columns: ["A", "B"], rows: [["A", "B", "C"]] },
        ],
      }).success,
    ).toBe(false);
    expect(
      documentSchema.safeParse({
        ...base,
        sponsor: { name: "Fixture", url: "javascript:alert(1)" },
      }).success,
    ).toBe(false);
  });
});
