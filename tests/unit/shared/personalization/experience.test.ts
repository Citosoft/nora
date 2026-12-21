import assert from "node:assert/strict";
import test from "node:test";
import { defaultExperience, effectiveExperience } from "@shared/personalization/experience";

test("the app role determines the layout and no role defaults to Developer", () => {
  assert.equal(effectiveExperience({ defaultRole: null }), "developer");
  for (const id of ["designer", "developer"] as const) assert.equal(defaultExperience({ id }), "developer");
  for (const id of ["operations", "general", "product", "writing", "research"] as const) assert.equal(defaultExperience({ id }), "work");
  assert.equal(defaultExperience({ id: "custom" }), "work");
});
