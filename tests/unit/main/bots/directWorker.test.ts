import assert from "node:assert/strict";
import test from "node:test";
import { directBindingChange } from "@main/bots/direct/worker";
import type { DirectCoordinatorOptions } from "@main/types/bots/chats.types";
import { NORA_CHAT } from "@shared/bots/noraChat";
import type { ConversationRun, ProviderBinding } from "@shared/types/conversation/contracts.types";
import { conversation } from "../nora-tools/fixture";

const codex: ProviderBinding = { kind: "codex", instanceId: "codex", model: "gpt", reasoning: null, permissionPolicy: "default" };
const claude: ProviderBinding = { ...codex, kind: "claude", instanceId: "claude", model: "opus" };
const refused = { state: "failed", failure: { code: "authentication", message: "Sign in", retryable: true } } as ConversationRun;
const answered = { state: "completed", failure: null } as ConversationRun;

/** Nora's task runs on Codex; a new task would start on Claude, the only provider signed in. */
function change(runs: ConversationRun[]) {
  const task = conversation("task", { provider: codex });
  const deps = {
    host: { header: () => ({ conversation: task }), conversationHistory: () => ({ scope: "runs", nextBefore: null, runs }) },
    noraBinding: async (_workspace: unknown, previous?: ProviderBinding) => previous ?? claude
  } as unknown as DirectCoordinatorOptions;
  return directBindingChange(deps, NORA_CHAT.id, "task");
}

test("a task only ever refused for being signed out moves to a provider that is signed in", async () => {
  assert.deepEqual(await change([refused, refused]), { expected: codex, next: claude });
});

test("a task with an answer stays on its provider when that signs out", async () => {
  assert.equal(await change([answered, refused]), undefined);
  assert.equal(await change([]), undefined);
});
