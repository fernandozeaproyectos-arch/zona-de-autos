import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, it, expect } from "vitest";
import { ConsentVideo } from "@/components/content/consent-video";
import { FavoriteButton } from "@/components/site/favorites";
import { embedSource } from "@/features/community/media";
import { retrievalTerms, pollSchema, newsletterConsentSchema } from "@/features/community/model";
const asset = {
  id: "11111111-1111-4111-8111-111111111111",
  url: "https://www.youtube-nocookie.com/embed/abcdefghijk",
  alt: "Video original de prueba",
  license: "Fixture autorizada",
  attribution: "Equipo de prueba",
  mimeType: "video/youtube",
  captionsUrl: "https://media.example.test/captions.vtt",
};
afterEach(() => {
  cleanup();
  localStorage.clear();
});
describe("community consent and safe internal retrieval", () => {
  it("mounts no third-party frame or video before explicit per-player consent", () => {
    const { container } = render(<ConsentVideo asset={asset} />);
    expect(container.querySelector("iframe, video, source, track")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Permitir y cargar video" }));
    const frame = container.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toBe(asset.url + "?autoplay=0&rel=0");
    expect(frame).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.click(screen.getByRole("button", { name: "Retirar permiso y cerrar video" }));
    expect(container.querySelector("iframe")).toBeNull();
  });
  it("also gates native video and captions, keeping preload none after consent", () => {
    const { container } = render(
      <ConsentVideo
        asset={{ ...asset, mimeType: "video/mp4", url: "https://media.example.test/original.mp4" }}
      />,
    );
    expect(container.querySelector("video,track")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Permitir y cargar video" }));
    expect(container.querySelector("video")).toHaveAttribute("preload", "none");
    expect(container.querySelector("video")).not.toHaveAttribute("autoplay");
  });
  it("only allows canonical approved embed hosts/paths without tracking parameters", () => {
    expect(embedSource("video/vimeo", "https://player.vimeo.com/video/12345")?.src).toContain(
      "dnt=1",
    );
    for (const url of [
      "https://www.youtube.com/embed/abcdefghijk",
      "https://www.youtube-nocookie.com.evil.test/embed/abcdefghijk",
      "https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1",
      "https://user@www.youtube-nocookie.com/embed/abcdefghijk",
      "javascript:alert(1)",
    ])
      expect(embedSource("video/youtube", url)).toBeNull();
  });
  it("does not save favorites before opt-in and only stores typed IDs", () => {
    render(<FavoriteButton kind="article" id={asset.id} />);
    expect(localStorage.length).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Activar favoritos locales y guardar" }));
    expect(JSON.parse(localStorage.getItem("zona-favorites-v1")!)).toEqual({
      consent: true,
      items: [{ kind: "article", id: asset.id }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Quitar de favoritos" }));
    expect(JSON.parse(localStorage.getItem("zona-favorites-v1")!).items).toEqual([]);
  });
  it("bounds retrieval instead of treating prompt text as instructions", () => {
    expect(retrievalTerms("¿Qué precio tiene el Modelo Atlas?")).toEqual(["modelo", "atlas"]);
    expect(retrievalTerms("uno dos tres cuatro cinco")).toHaveLength(3);
    expect(retrievalTerms("¿Cuál es el mejor auto?")).toEqual([]);
  });
  it("rejects repeated choices and absent newsletter permission", () => {
    expect(
      pollSchema.safeParse({
        question: "Pregunta original",
        choices: ["Uno", "uno"],
        startsAt: "2026-01-01T00:00:00Z",
        endsAt: "2026-01-02T00:00:00Z",
      }).success,
    ).toBe(false);
    expect(
      newsletterConsentSchema.safeParse({
        email: "fixture@example.test",
        consent: false,
        consentVersion: "newsletter-v1",
      }).success,
    ).toBe(false);
  });
});
