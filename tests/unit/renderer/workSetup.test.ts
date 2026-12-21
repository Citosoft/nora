import assert from "node:assert/strict";
import test from "node:test";
import { connectWorkAccount } from "@/components/app/logic/workSetup";
import { enabledAccountProviders } from "@/components/app/logic/enabledAccountProviders";
import type { WorkSetupActions, SetupStep } from "@/components/app/types/workSetup.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import { claudeProvider, codexProvider, pickerCatalog } from "./modelPickerFixtures";

const claude = { ...claudeProvider, instanceId: "local" };
const codex = { ...codexProvider, instanceId: "local" };
function setup(changes: Partial<WorkSetupActions> = {}) {
  const saved: ThreadModelDefault[] = [];
  const steps: SetupStep[] = [];
  const controller = new AbortController();
  const actions: WorkSetupActions = {
    providers: [codex, claudeProvider], signal: controller.signal,
    async install(kind) { assert.equal(kind, "claude"); return [codex, claudeProvider, claude]; },
    async read(provider) { assert.equal(provider, claude); return { status: "ready", account: { state: "signed-out" } }; },
    async login(provider) {
      assert.equal(provider, claude);
      return { status: "ready", account: { state: "signed-in", method: "Claude", label: null } };
    },
    async catalog(provider) { return pickerCatalog(provider); },
    async save(model) { saved.push(model); },
    progress(step) { steps.push(step); },
    ...changes
  };
  return { saved, steps, controller, actions };
}

test("one choice installs the missing local provider, signs in and sets it ahead of an unrelated provider", async () => {
  const { actions, steps, saved } = setup();
  assert.deepEqual(enabledAccountProviders(actions.providers, ["claude", "codex"], "local"), [codex]);
  await connectWorkAccount("claude", actions);
  assert.deepEqual(steps, ["download", "check", "login", "models", "save"]);
  assert.deepEqual(saved, [{ kind: "claude", instanceId: "local", model: "first" }]);
});

test("a connected ChatGPT account skips installation and login and retains a valid choice", async () => {
  const preferred: ThreadModelDefault = { kind: "codex", instanceId: "local", model: "second" };
  const { actions, steps, saved } = setup({
    preferred, async read() { return { status: "ready", account: { state: "signed-in", method: "ChatGPT", label: null } }; }
  });
  await connectWorkAccount("codex", actions);
  assert.deepEqual(steps, ["check", "models", "save"]);
  assert.deepEqual(saved, [preferred]);
});

test("skipping during a download prevents browser sign-in and changing the default", async () => {
  const { actions, steps, controller, saved } = setup();
  const pending = connectWorkAccount("claude", actions);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(steps, ["download"]);
  assert.deepEqual(saved, []);
});

test("failed installation, incomplete login and unusable models never save a default", async () => {
  const empty = pickerCatalog(claude);
  empty.catalog.models = [];
  const signedOut = pickerCatalog(claude);
  signedOut.catalog.authentication = "required";
  const failures: Partial<WorkSetupActions>[] = [
    { async install() { return [claudeProvider]; } },
    { async login() { return { status: "ready", account: { state: "signed-out" } }; } },
    { async catalog() { return empty; } },
    { async catalog() { return signedOut; } },
    { async catalog() { return pickerCatalog(codex); } }
  ];
  for (const failure of failures) {
    const { actions, saved } = setup(failure);
    await assert.rejects(connectWorkAccount("claude", actions));
    assert.deepEqual(saved, []);
  }
});
