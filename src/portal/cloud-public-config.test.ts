import { describe, expect, it } from "vitest";
import { cloudPublicDefines } from "../../cloud-public-config";

describe("browser Cloud connection configuration", () => {
  it("provides a public connection when deployment variables are missing", () => {
    const defines = cloudPublicDefines({});
    expect(JSON.parse(defines["import.meta.env.VITE_SUPABASE_URL"] || '""'))
      .toMatch(/^https:\/\//);
    expect(JSON.parse(defines["import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY"] || '""'))
      .toMatch(/^sb_publishable_/);
    expect(Object.keys(defines).sort()).toEqual([
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY",
      "import.meta.env.VITE_SUPABASE_URL",
    ]);
  });

  it("preserves explicit environment settings for isolated previews", () => {
    const defines = cloudPublicDefines({
      VITE_SUPABASE_URL: "https://preview.example.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_preview",
    });
    expect(defines["import.meta.env.VITE_SUPABASE_URL"])
      .toBe('"https://preview.example.test"');
    expect(defines["import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY"])
      .toBe('"sb_publishable_preview"');
  });
});