import { test } from "node:test";
import assert from "node:assert/strict";
import { editorialAreas, searchAreas } from "../src/features/navigation/areas.ts";

test("eight areas have unique safe anchor identifiers", () => {
  assert.equal(editorialAreas.length, 8);
  assert.equal(new Set(editorialAreas.map((area) => area.id)).size, 8);
  for (const area of editorialAreas) assert.match(area.id, /^[a-z]+(?:-[a-z]+)*$/);
});
test("search handles accents, whitespace, multiple words and no results", () => {
  assert.equal(searchAreas("  TECNOLOGIA ")[0]?.id, "tecnologia");
  assert.equal(searchAreas("pruebas comparativas")[0]?.id, "pruebas-y-comparativas");
  assert.equal(searchAreas("   ").length, 8);
  assert.equal(searchAreas("zzzz-no-content").length, 0);
});
