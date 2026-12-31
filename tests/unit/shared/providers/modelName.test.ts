import assert from "node:assert/strict";
import test from "node:test";
import { modelName, versionedModelName, withModelNames } from "@shared/providers/modelName";
import { PROVIDER_KINDS } from "@shared/providers/providerKinds";
import { pickerCatalog } from "../../renderer/modelPickerFixtures";

test("automatic selections show their provider, including without a loaded catalog", () => {
  assert.equal(modelName("default[]"), "Auto");
  assert.equal(modelName("default[]", "cursor", "Default"), "Cursor Auto");
  assert.equal(modelName("default", "claude"), "Claude Auto");
  assert.equal(modelName("agent-default", "goose"), "Goose Auto");
  for (const kind of PROVIDER_KINDS) {
    assert.match(modelName("default[]", kind), / Auto$/);
    assert.equal(modelName("default", kind, "Specific model"), "Specific model");
  }
});

test("catalog labels preserve selection IDs and distinct named models", () => {
  const { catalog } = pickerCatalog();
  const models = [{ ...catalog.models[0], id: "default", name: "GPT Example" },
    { ...catalog.models[1], id: "auto", name: "Auto" }];
  const result = withModelNames({ ...catalog, models });
  assert.deepEqual(result.models.map(({ id, name }) => [id, name]), [["default", "GPT Example"], ["auto", "Codex Auto"]]);
  assert.equal(models[1].name, "Auto");
  assert.equal(modelName("my-default-model", "codex"), "my-default-model");
  assert.equal(modelName("custom[mode=fast]", "cursor"), "custom[mode=fast]");
});

test("a version given only in the description joins the name, and other descriptions do not", () => {
  assert.equal(versionedModelName({ name: "Opus", description: "Opus 5.6 · For complex work" }), "Opus 5.6");
  assert.equal(versionedModelName({ name: "Opus", description: "Opus for complex work" }), "Opus");
  assert.equal(versionedModelName({ name: "GPT-6.3-Astra", description: "Our most capable model." }), "GPT-6.3-Astra");
  assert.equal(versionedModelName({ name: "Sonnet" }), "Sonnet");
});
