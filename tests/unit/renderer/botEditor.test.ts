import assert from "node:assert/strict";
import test from "node:test";
import { botEditorDraft, botFromEditorDraft, movedBotEditorDraft, newBotEditorDraft, templateEditorDraft } from "@/components/app/logic/botEditor";
import { BOT_TEMPLATES } from "@shared/bots/templates";
import { bot } from "../shared/bots/fixtures";
import { threadBoot } from "./threadWorkspaceFixtures";

const model = { kind: "claude" as const, instanceId: "claude", model: "claude-opus-5-5" };

test("new bots need a name and model and get a free slug id", () => {
  const draft = newBotEditorDraft({ kind: "global" }, null, 5);
  assert.deepEqual(botFromEditorDraft(draft, null, new Set()), { ok: false, message: "Give your bot a name." });
  assert.deepEqual(botFromEditorDraft({ ...draft, name: "Ada" }, null, new Set()), { ok: false, message: "Choose a provider and model for this bot." });
  const result = botFromEditorDraft({ ...draft, name: "Ada", model }, null, new Set(["ada"]));
  assert.ok(result.ok);
  assert.equal(result.bot.id, "ada-2");
  assert.deepEqual(result.bot.binding, { ...model, reasoning: null, permissionPolicy: null });
});

test("edits keep the id and carry reasoning and policy only while the provider is unchanged", () => {
  const existing = bot("ada", { kind: "global" }, { binding: { ...model, reasoning: "high", permissionPolicy: "auto" } });
  const same = botFromEditorDraft({ ...botEditorDraft(existing), name: "Ada Renamed", model: { ...model, model: "claude-sonnet-5-5" } }, existing, new Set(["ada"]));
  assert.ok(same.ok);
  assert.equal(same.bot.id, "ada");
  assert.equal(same.bot.binding.reasoning, "high");
  const moved = botFromEditorDraft({ ...botEditorDraft(existing), model: { kind: "codex", instanceId: "codex", model: "gpt-6" } }, existing, new Set());
  assert.ok(moved.ok);
  assert.deepEqual([moved.bot.binding.reasoning, moved.bot.binding.permissionPolicy], [null, null]);
  const tooLong = botFromEditorDraft({ ...botEditorDraft(existing), role: "r".repeat(81) }, existing, new Set());
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.match(tooLong.message, /^Role:/);
});

test("every template is a valid bot once a model is chosen, with distinct ids and faces", () => {
  assert.equal(new Set(BOT_TEMPLATES.map((template) => template.id)).size, BOT_TEMPLATES.length);
  assert.equal(new Set(BOT_TEMPLATES.map((template) => `${template.avatar.shape}/${template.avatar.palette}`)).size, BOT_TEMPLATES.length);
  for (const template of BOT_TEMPLATES) {
    const result = botFromEditorDraft(templateEditorDraft(template, { kind: "global" }, model, 3), null, new Set());
    assert.ok(result.ok, template.id);
    assert.deepEqual(result.ok && result.bot.avatar, { seed: 3, ...template.avatar });
  }
});

test("bot editor preserves explicit connector assignments and treats omit as none", () => {
  const connectorIds = ["00000000-0000-4000-8000-000000000001"];
  const existing = bot("ada", { kind: "global" }, { connectorIds });
  const draft = botEditorDraft(existing);
  assert.deepEqual(draft.connectorIds, connectorIds);
  for (const ids of [connectorIds, []]) {
    const result = botFromEditorDraft({ ...draft, connectorIds: ids }, existing, new Set());
    assert.ok(result.ok);
    assert.deepEqual(result.bot.connectorIds, ids);
  }
  const omitted = botFromEditorDraft({ ...draft, connectorIds: undefined }, existing, new Set());
  assert.ok(omitted.ok);
  assert.deepEqual(omitted.bot.connectorIds, [], "omitted connectors save as none");
  const legacy = botEditorDraft(bot("old", { kind: "global" }));
  assert.deepEqual(legacy.connectorIds, [], "older bots without connectorIds open as none");
  const invalid = botFromEditorDraft({ ...draft, connectorIds: ["invalid-id"] }, existing, new Set());
  assert.equal(invalid.ok, false);
});

test("fallback and routine models round-trip, keep reasoning per tier and drop when cleared", () => {
  const fallbackBinding = { kind: "codex" as const, instanceId: "codex", model: "gpt-6", reasoning: "low", permissionPolicy: "auto" };
  const routineBinding = { ...model, model: "claude-haiku-5", reasoning: null, permissionPolicy: null };
  const existing = bot("ada", { kind: "global" }, { binding: { ...model, reasoning: null, permissionPolicy: null }, fallbackBinding, routineBinding });
  const draft = botEditorDraft(existing);
  assert.deepEqual(draft.fallbackModel, { kind: "codex", instanceId: "codex", model: "gpt-6" });
  assert.deepEqual(draft.routineModel, { ...model, model: "claude-haiku-5" });
  const kept = botFromEditorDraft(draft, existing, new Set());
  assert.ok(kept.ok);
  assert.deepEqual(kept.bot.fallbackBinding, fallbackBinding, "reasoning and policy carry over while the fallback provider is unchanged");
  assert.deepEqual(kept.bot.routineBinding, routineBinding);
  const cleared = botFromEditorDraft({ ...draft, fallbackModel: null, routineModel: null }, existing, new Set());
  assert.ok(cleared.ok);
  assert.equal("fallbackBinding" in cleared.bot, false);
  assert.equal("routineBinding" in cleared.bot, false);
  const fresh = newBotEditorDraft({ kind: "global" }, model, 1);
  assert.deepEqual([fresh.fallbackModel, fresh.routineModel], [null, null]);
  const added = botFromEditorDraft({ ...fresh, name: "Bo", routineModel: { kind: "codex", instanceId: "codex", model: "gpt-6-mini" } }, null, new Set());
  assert.ok(added.ok);
  assert.deepEqual(added.bot.routineBinding, { kind: "codex", instanceId: "codex", model: "gpt-6-mini", reasoning: null, permissionPolicy: null });
});

test("guardrails round-trip through the editor and invalid guardrails block saving", () => {
  const guardrails = { quietHours: { enabled: true, start: "22:00", end: "07:30", timezone: "Europe/London", policy: "skip" as const }, autoPauseAfterFailures: 0, maxRunsPerDay: 12 };
  const existing = bot("ada", { kind: "global" }, { guardrails });
  const draft = botEditorDraft(existing);
  const saved = botFromEditorDraft(draft, existing, new Set());
  assert.ok(saved.ok);
  assert.deepEqual(saved.bot.guardrails, guardrails);
  const defaults = botFromEditorDraft({ ...newBotEditorDraft({ kind: "global" }, model, 1), name: "Bo" }, null, new Set());
  assert.ok(defaults.ok);
  assert.equal("guardrails" in defaults.bot, false, "default guardrails are omitted");
  const invalid = botFromEditorDraft({ ...draft, guardrails: { ...draft.guardrails, maxRunsPerDay: "0" } }, existing, new Set());
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.match(invalid.message, /^Routine guardrails:/);
});

test("bot editor defaults new bots to automatic policy and guided onboarding, and persists explicit policy overrides", () => {
  const fresh = newBotEditorDraft({ kind: "global" }, model, 2);
  assert.equal(fresh.permissionPolicy, null);
  assert.equal(fresh.seedBootstrap, true);
  const explicit = botFromEditorDraft({ ...fresh, name: "Ada", permissionPolicy: "default" }, null, new Set());
  assert.ok(explicit.ok);
  assert.equal(explicit.bot.binding.permissionPolicy, "default");
  const reopened = botEditorDraft(explicit.bot);
  assert.equal(reopened.permissionPolicy, "default");
  const backToAuto = botFromEditorDraft({ ...reopened, permissionPolicy: null }, explicit.bot, new Set());
  assert.ok(backToAuto.ok);
  assert.equal(backToAuto.bot.binding.permissionPolicy, null);
});

test("a new bot moved to another device keeps what was typed and only the models that device can run", () => {
  const [provider] = threadBoot.providers;
  const there = { kind: provider.kind, instanceId: provider.instanceId, model: "their-default" };
  const picked = { ...there, model: "picked" };
  const boot = { ...threadBoot, personalization: { ...threadBoot.personalization, threadModel: there } };
  const draft = { ...newBotEditorDraft({ kind: "workspace", workspaceId: "project", storage: "private" }, model, 7), name: "Ada", instructions: "Be brief.",
    connectorIds: ["one"], accountConnectors: ["Mail"], permissionPolicy: "auto", fallbackModel: picked, routineModel: model };
  const moved = movedBotEditorDraft({ draft, suggestedModel: model }, boot);
  assert.deepEqual(moved, { ...draft, scope: { kind: "global" }, connectorIds: [], accountConnectors: [], permissionPolicy: null, model: there, routineModel: null });
  assert.deepEqual(movedBotEditorDraft({ draft: { ...draft, model: picked }, suggestedModel: there }, boot).model, picked, "a chosen model stays");
  assert.equal(movedBotEditorDraft({ draft: { ...draft, model: picked }, suggestedModel: there }, boot).permissionPolicy, "auto");
  assert.deepEqual(movedBotEditorDraft({ draft: { ...draft, model: there }, suggestedModel: there }, { ...boot, personalization: { ...boot.personalization, threadModel: picked } }).model, picked,
    "a model that was only suggested gives way to the new device's");
  assert.equal(movedBotEditorDraft({ draft, suggestedModel: null }, threadBoot).model, null, "a model it cannot run is dropped");
});
