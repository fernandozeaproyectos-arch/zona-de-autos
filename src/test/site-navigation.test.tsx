import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Brand } from "@/components/site/site-shell";
import { EditorialHome } from "@/components/site/editorial-home";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.classList.remove("dark");
  localStorage.clear();
});
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});

describe("Site navigation", () => {
  it("resolves all internal section links and keeps unique identifiers", () => {
    const { container } = render(<EditorialHome />);
    const ids = [...container.querySelectorAll("[id]")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      expect(container.querySelector(link.getAttribute("href")!)).not.toBeNull();
    }
    expect(
      within(screen.getByRole("navigation", { name: "Navegación principal" })).getAllByRole("link"),
    ).toHaveLength(8);
  });
  it("opens navigation and Escape restores focus", () => {
    render(<EditorialHome />);
    const button = screen.getByRole("button", { name: /Menú/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(screen.getByRole("navigation", { name: "Navegación principal" }), {
      key: "Escape",
    });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });
  it("searches real sections and reports empty results", () => {
    render(<EditorialHome />);
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "tecnologia" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(screen.getByRole("status")).toHaveTextContent("1 área encontrada");
    fireEvent.change(input, { target: { value: "zzzz-no-content" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(screen.getByRole("status")).toHaveTextContent("No encontramos áreas");
  });
  it("keeps a readable logo fallback when the image failed before hydration", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(0);
    const { container } = render(<Brand />);
    expect(screen.getByText("ZonaDeAutos.com")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
  it("keeps readable branding while the official image is pending and after a load failure", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(false);
    const { container } = render(<Brand />);
    const fallback = screen.getByText("ZonaDeAutos.com");
    const image = container.querySelector("img")!;
    expect(fallback).not.toHaveAttribute("hidden");
    expect(image).toHaveStyle({ opacity: "0" });
    fireEvent.load(image);
    expect(fallback).toHaveAttribute("hidden");
    expect(image).toHaveStyle({ opacity: "1" });
    fireEvent.error(image);
    expect(container.querySelector("img")).toBeNull();
    expect(fallback).not.toHaveAttribute("hidden");
  });
  it("persists theme and works without writable storage", () => {
    render(<EditorialHome />);
    fireEvent.click(screen.getByRole("button", { name: "Modo oscuro" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("zona-theme")).toBe("dark");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    fireEvent.click(screen.getByRole("button", { name: "Modo oscuro" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });
});
