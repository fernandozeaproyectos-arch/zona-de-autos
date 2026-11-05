import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ArticlePreview } from "@/components/cms/structured-editor";
import { documentSchema, type ArticleDocument, type References } from "@/features/cms/model";
const id = "11111111-1111-4111-8111-111111111111";
const refs: References = {
  authors: [{ id, user_id: id, name: "Autor de prueba", bio: "" }],
  terms: [],
  sources: [],
  media: [],
};
const document: ArticleDocument = {
  title: "Título de prueba",
  slug: "titulo-de-prueba",
  excerpt: "Resumen",
  authorId: id,
  categoryId: id,
  sourceIds: [],
  tagIds: [],
  blocks: [{ type: "paragraph", text: "<img src=x onerror=alert(1)><script>unsafe()</script>" }],
};
afterEach(cleanup);
describe("Private CMS preview and document boundaries", () => {
  it("renders stored text as text, never executable HTML", () => {
    const { container } = render(<ArticlePreview document={document} refs={refs} />);
    expect(
      screen.getByText(document.blocks[0]!.type === "paragraph" ? document.blocks[0]!.text : ""),
    ).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(/PREVISUALIZACIÓN PRIVADA/)).toBeInTheDocument();
  });
  it("rejects HTML blocks, unexpected fields and script URLs while preserving structured text", () => {
    expect(documentSchema.safeParse(document).success).toBe(true);
    expect(
      documentSchema.safeParse({ ...document, blocks: [{ type: "html", html: "<script/>" }] })
        .success,
    ).toBe(false);
    expect(documentSchema.safeParse({ ...document, role: "superadministrador" }).success).toBe(
      false,
    );
    expect(
      documentSchema.safeParse({
        ...document,
        blocks: [{ type: "image", mediaId: "javascript:alert(1)" }],
      }).success,
    ).toBe(false);
    expect(documentSchema.safeParse({ ...document, blocks: [] }).success).toBe(true);
  });
});
