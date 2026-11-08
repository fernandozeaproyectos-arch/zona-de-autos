import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CinematicHero } from "@/components/site/cinematic-hero";
import { JourneyPlanner } from "@/components/site/journey-planner";
import { EditorialHome } from "@/components/site/editorial-home";
import { calculatorResult } from "@/features/tools/calculations";
afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});
describe("Ignition interactions", () => {
  it("changes the editorial perspective with keyboard navigation and keeps real destinations", () => {
    render(<CinematicHero />);
    const passion = screen.getByRole("tab", { name: /Pasión/ });
    fireEvent.keyDown(passion, { key: "ArrowRight" });
    const innovation = screen.getByRole("tab", { name: /Innovación/ });
    expect(innovation).toHaveAttribute("aria-selected", "true");
    expect(innovation).toHaveFocus();
    expect(screen.getByRole("heading", { level: 1, name: /El futuro/ })).toBeInTheDocument();
    fireEvent.keyDown(innovation, { key: "End" });
    expect(screen.getByRole("link", { name: /Explorar vehículos/ })).toHaveAttribute(
      "href",
      "/vehiculos",
    );
    fireEvent.keyDown(screen.getByRole("tab", { name: /Tu decisión/ }), { key: "Home" });
    expect(passion).toHaveAttribute("aria-selected", "true");
    expect(passion).toHaveFocus();
  });
  it("waits for an edited assumption and transfers a zero-interest calculation to the full calculator", () => {
    render(<JourneyPlanner />);
    fireEvent.click(screen.getByRole("radio", { name: "Calcular" }));
    expect(screen.getByText("Ajusta un valor para calcular")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Monto a financiar/), { target: { value: "240000" } });
    fireEvent.change(screen.getByLabelText(/Tasa nominal anual/), { target: { value: "0" } });
    expect(screen.getByRole("status")).toHaveTextContent(/5,000\.00/);
    const link = screen.getByRole("link", { name: /Ver el cálculo completo/ });
    const url = new URL(link.getAttribute("href")!, "http://example.test");
    const parsed = calculatorResult(Object.fromEntries(url.searchParams));
    expect(parsed.errors).toEqual([]);
    if (parsed.result?.kind !== "financing")
      throw new Error("The shared scenario must parse as financing");
    expect(parsed.result.regularPaymentMinor).toBe(500000);
    expect(parsed.result.totalInterestMinor).toBe(0);
  });
  it("opens the actual accordion section when following the header navigation", () => {
    const { container } = render(<EditorialHome />);
    const section = container.querySelector<HTMLDetailsElement>("#tecnologia")!;
    expect(section.open).toBe(false);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Navegación principal" })).getByRole("link", {
        name: "Tecnología",
      }),
    );
    expect(section.open).toBe(true);
    expect(section).toHaveFocus();
  });
});
