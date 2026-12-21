import assert from "node:assert/strict";
import test from "node:test";
import { buildChatTimeline } from "@/components/app/logic/chatTimeline";
import { activeChatModel, configuredChatModel, pendingChatModel } from "@/components/app/logic/chatModel";
import { buildChatWorkThreads } from "@/components/app/logic/chatWorkThreads";
import { emptyPersonalization } from "@shared/personalization/settings";
import { emptyBotSettings } from "@shared/bots/catalog";
import { conversation } from "../main/nora-tools/fixture";
import { bot } from "../shared/bots/fixtures";
import { codexProvider, pickerCatalog } from "./modelPickerFixtures";

test("Nora's label follows the selected model, thread default and available catalog in runtime order", () => {
  const threadModel = { ...codexProvider, model: "second" };
  const personalization = { ...emptyPersonalization(), threadModel };
  const catalog = pickerCatalog();
  const boot = { personalization, sharedBots: [] };
  assert.equal(configuredChatModel(boot, "w", "nora", catalog), "Second model");
  for (const model of ["first", "removed"]) {
    const selected = { ...personalization, noraChatModel: { ...threadModel, model } };
    assert.equal(configuredChatModel({ ...boot, personalization: selected }, "w", "nora", catalog), "First model");
  }
  const automatic = { ...boot, personalization: emptyPersonalization() };
  assert.equal(configuredChatModel(automatic, "w", "nora", catalog), "First model");
  assert.equal(configuredChatModel(automatic, "w", "nora", { status: "idle" }), null);
  assert.equal(configuredChatModel(boot, "w", "nora", { status: "loading" }), "second");
});

test("Nora displays the provider's named default and keeps the saved ID for model selection", () => {
  const catalog = pickerCatalog();
  catalog.catalog.models[0] = { ...catalog.catalog.models[0], id: "default", name: "Named model" };
  const selected = { ...codexProvider, model: "default" };
  const boot = { personalization: { ...emptyPersonalization(), noraChatModel: selected }, sharedBots: [] };
  assert.equal(configuredChatModel(boot, "w", "nora", catalog), "Named model");
  assert.equal(configuredChatModel(boot, "w", "nora", { status: "loading" }), "Codex Auto");
  assert.equal(selected.model, "default");
});

test("specialists use their own binding independently of Nora", () => {
  const ada = bot("ada");
  const personalization = { ...emptyPersonalization(), bots: { ...emptyBotSettings(), global: [ada] } };
  assert.equal(configuredChatModel({ personalization, sharedBots: [] }, "w", "ada", pickerCatalog()), ada.binding.model);
});

test("the active model belongs to the replying task, excluding simultaneous branches and nested workers", () => {
  const task = conversation("task", { parentId: "chat" });
  task.provider.model = "fallback";
  const threads = buildChatWorkThreads([conversation("branch", { parentId: "chat", chatBranch: { from: null } }),
    conversation("worker", { parentId: "task" }), task].map(entry => ({
    conversation: entry, latestRun: null, queuedCount: 1, pendingRequestCount: 0
  })), "chat", []);
  assert.equal(activeChatModel(threads, "chat"), "fallback");
  assert.equal(activeChatModel(threads.filter(thread => thread.id !== "task"), "chat"), null);
});

test("a second model selection replaces the pending choice until the next reply uses it", () => {
  const task = conversation("task", { parentId: "chat", provider: { ...codexProvider, model: "first", reasoning: null, permissionPolicy: "read" } });
  const [thread] = buildChatWorkThreads([{ conversation: task, latestRun: null, queuedCount: 0, pendingRequestCount: 0 }], "chat", []);
  const entries = buildChatTimeline([{ kind: "message", role: "assistant", id: "reply", runId: "run", createdAt: task.createdAt,
    text: "Saved", complete: true, workThreadId: task.id }]);
  const pending = (model: string, current = thread) => pendingChatModel({ providers: [codexProvider],
    personalization: { ...emptyPersonalization(), noraChatModel: { ...codexProvider, model } } }, entries, new Map([[current.id, current]]));
  assert.equal(pending("second"), "Codex · second");
  assert.equal(pending("third"), "Codex · third");
  assert.equal(pending("third", { ...thread, model: "third" }), null);
  assert.equal(pending("first", { ...thread, instanceId: "other" }), "Codex · first");
});
