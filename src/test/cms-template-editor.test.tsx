import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { ArticleEditor } from "@/components/cms/article-editor";
import { cmsApi } from "@/components/cms/cms-api";
import type { ArticleDetail, References } from "@/features/cms/model";
vi.mock("@/components/cms/cms-api", () => ({ cmsApi: vi.fn() }));
// This unit covers multiline editing; quality is exercised by its engine, DB and browser tests.
vi.mock("@/components/cms/quality-panel", () => ({ QualityPanel: () => null }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("preserves multiline analysis editing and saves normalized points on an existing draft", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const document = {
    title: "Fixture análisis",
    slug: "fixture-analisis",
    excerpt: "Resumen",
    authorId: id,
    categoryId: id,
    sourceIds: [],
    tagIds: [],
    format: "analisis" as const,
    keyPoints: ["Punto inicial"],
    blocks: [{ type: "paragraph" as const, text: "Texto de prueba" }],
  };
  const article: ArticleDetail = {
    id,
    slug: document.slug,
    title: document.title,
    state: "draft",
    lock_version: 2,
    owner_id: id,
    updated_at: "2026-11-03T00:00:00Z",
    current_revision_id: id,
    approved_revision_id: null,
    published_revision_id: null,
    scheduled_at: null,
    revision: { id, version: 1, document, created_at: "2026-11-03T00:00:00Z", created_by: id },
    history: [],
    audit: [],
  };
  const refs: References = {
    authors: [{ id, user_id: id, name: "Fixture autor", bio: "" }],
    terms: [{ id, kind: "category", name: "Noticias", slug: "noticias" }],
    sources: [],
    media: [],
  };
  vi.mocked(cmsApi).mockResolvedValue({ ok: true });
  render(
    <ArticleEditor
      actor={{ id, displayName: "Fixture editor", role: "editor" }}
      article={article}
      refs={refs}
      onSaved={async () => {}}
      onClose={() => {}}
    />,
  );
  const points = screen.getByLabelText("Puntos clave (uno por línea)");
  fireEvent.change(points, { target: { value: "Primera clave\nSegunda clave\n" } });
  expect(points).toHaveValue("Primera clave\nSegunda clave\n");
  fireEvent.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
  await waitFor(() =>
    expect(cmsApi).toHaveBeenCalledWith(
      `/articles/${id}`,
      expect.objectContaining({
        version: 2,
        document: expect.objectContaining({ keyPoints: ["Primera clave", "Segunda clave"] }),
      }),
    ),
  );
});
