import { defaultExperience } from "@shared/personalization/experience";
import { bot } from "../../shared/bots/fixtures";
import { settingsPortsFixture } from "./settingsFixture";
import { agentSettingsPatchSchema, agentSettingsSchema } from "@shared/nora-tools/settings";
import { windowSettingsReplySchema } from "@shared/nora-tools/windowSettings";
import assert from "node:assert/strict";
import test from "node:test";
import { noraFixture } from "./fixture";
import { createSettingsUpdates } from "@main/helpers/settingsUpdates";
import { createSettingsOperations } from "@main/nora-tools/operations/settings";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { noraToolsStatus } from "@shared/nora-tools/catalog";

test("settings tools return safe preferences and apply partial nested updates", async () => {
  const f = noraFixture();
  assert.equal(agentSettingsPatchSchema.safeParse({ personalization: { experience: "developer" } }).success, false);
  const before = structuredClone(f.settings);
  const read = await f.deps.settings.read();
  assert.equal("ai" in read.general, true);
  assert.equal("personalization" in read, true);
  assert.equal(read.threads.automaticTitles, true);
  const saved = await f.deps.settings.update({ general: { agentCompletionNotificationsEnabled: false }, threads: { automaticTitles: false, settleAfterDays: 7 } });
  assert.equal(saved.general.agentCompletionNotificationsEnabled, false);
  assert.equal(saved.threads.automaticTitles, false);
  assert.equal(saved.threads.settleAfterDays, 7);
  assert.deepEqual(f.settings.ai, before.ai);
  assert.deepEqual(f.settings.personalization.defaultRole, before.personalization.defaultRole);
  assert.equal(f.settings.confirmSplitViewDelete, before.confirmSplitViewDelete);
  assert.equal(f.settingsNotifications, 1);
});

test("settings tools reject unknown fields, empty patches, invalid values and missing providers without saving", async () => {
  const f = noraFixture();
  for (const patch of [{}, { general: {} }, { general: { confirmSplitViewDelete: "false" } }, { general: { unsupported: true } },
    { general: { ai: { apiKeys: { openai: "private" } } } }, { local: { githubToken: "private" } },
    { local: { gitlabToken: "private" } }, { local: { vercelToken: "private" } },
    { threads: { settleAfterDays: 0 } }, { threads: { claudeAutoCompactTokens: 1 } },
    // Consent has to come from the person, so agents cannot change either privacy choice.
    { general: { analyticsConsentStatus: "granted" } }, { general: { usageStatisticsEnabled: false } }]) {
    // Tool arguments enter through an untyped protocol; exercise validation at that boundary too.
    await assert.rejects(async () => f.deps.settings.update(agentSettingsPatchSchema.parse(patch)));
  }
  await assert.rejects(f.deps.settings.update({ threads: { threadModel: { kind: "codex", instanceId: "missing", model: "gpt-6" } } }), /No installed provider/);
  assert.equal(f.settingsNotifications, 0);
});

test("model defaults can be selected and reset without disturbing other thread preferences", async () => {
  const f = noraFixture();
  const model = { kind: "codex" as const, instanceId: "codex", model: "gpt-6" };
  await f.deps.settings.update({ threads: { threadModel: model, subagentModel: model, followUp: "steer" } });
  assert.deepEqual((await f.deps.settings.read()).threads.threadModel, model);
  await f.deps.settings.update({ threads: { threadModel: null, subagentModel: null } });
  assert.equal(f.settings.personalization.threadModel, undefined);
  assert.equal((await f.deps.settings.read()).threads.subagentModel, null);
  assert.equal((await f.deps.settings.read()).threads.followUp, "steer");
});

test("settings operations merge against the latest serialized settings and notify only after persistence succeeds", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  let fail = true;
  let notifications = 0;
  const updates = createSettingsUpdates({ read: () => settings, onSaved() {}, async save(next) {
    if (fail) throw new Error("disk full");
    settings = next; return settings;
  } });
  const operations = createSettingsOperations({ ...settingsPortsFixture(), readSettings: () => settings, updateSettings: updates.update,
    onSettingsChanged() { notifications += 1; }, boot: () => ({ environmentId: "local", cursor: 0, personalization: settings.personalization,
      providers: [], workspaces: [], sharedBots: [], noraTools: noraToolsStatus("idle") }) });
  await assert.rejects(operations.update({ general: { confirmSplitViewDelete: false } }), /disk full/);
  assert.equal(notifications, 0);
  fail = false;
  await Promise.all([operations.update({ general: { confirmSplitViewDelete: false } }), operations.update({ threads: { automaticTitles: false } })]);
  assert.equal(settings.confirmSplitViewDelete, false);
  assert.equal(settings.personalization.threads?.automaticTitles, false);
  assert.equal(notifications, 2);
});


test("settings tools change theme, appearance, local preferences and sync through their owning stores", async () => {
  const f = noraFixture();
  const result = await f.deps.settings.update({ appearance: { themeMode: "dark", accentColor: "violet", uiFontId: "inter" },
    local: { defaultIdeId: "vscode" }, syncEnabled: true });
  assert.equal(result.appearance?.themeMode, "dark");
  assert.equal(result.appearance?.accentColor, "violet");
  assert.equal(result.appearance?.uiFontId, "inter");
  assert.equal(result.appearance?.terminalThemeId, "app");
  assert.equal(result.local?.defaultIdeId, "vscode");
  assert.deepEqual(Object.keys(result.local ?? {}).sort(), ["defaultIdeId", "forceMacTitleBarPreview"]);
  assert.equal(result.syncEnabled, true);
  assert.equal(f.settingsNotifications, 0);
  assert.deepEqual(await f.deps.settings.read(), result);
});

test("read and update omit sensitive settings without clearing the stored values", async () => {
  const f = noraFixture();
  const marker = "private-fixture-value";
  const stored = f.settings;
  stored.ai.apiKeys = { openai: marker, google: marker, anthropic: marker };
  stored.providerProfiles = [{ id: "work", label: "Work", providers: [], env: { TOKEN: marker }, secretEnv: { KEY: marker } }];
  stored.externalSecrets.references.push({ name: "KEY", purpose: "Test", projectId: null, providerId: "test", reference: marker });
  stored.terminalPresets = [{ id: "dev", name: "Dev", workingDirectory: "/workspace", commands: [marker] }];
  stored.computerUse.driverPath = marker;
  stored.obsidian.vaults = [{ id: "test", name: "Test", path: marker }];
  stored.personalization.bots = { global: [bot("helper", { kind: "global" }, { instructions: marker })], workspaces: {} };
  stored.personalization.defaultRole = { id: "custom", description: marker };
  stored.personalization.workspaceRoles.w = { id: "custom", description: marker };
  Object.assign(stored, { futurePrivateField: marker });
  Object.assign(stored.ai, { futurePrivateField: marker });
  Object.assign(stored.personalization, { futurePrivateField: marker });
  const before = structuredClone(stored);
  const read = await f.deps.settings.read();
  const updated = await f.deps.settings.update({ general: {
    ai: { modelByProvider: { openai: "test-model" }, simpleTaskProvider: "codex" },
    voice: { localModelId: "whisper-tiny.en" }, lifecycle: { launchAtLogin: true }, terminalQuickLaunchDefaults: { name: "Dev" }
  }, personalization: { defaultRole: { id: "developer" }, workspaceRoles: { w: { id: "designer" } } } });
  for (const response of [read, updated]) {
    assert.ok(!JSON.stringify(response).includes(marker));
    assert.ok(!("apiKeys" in response.general.ai));
    assert.ok(!("providerProfiles" in response.general));
    assert.ok(!("externalSecrets" in response.general));
    assert.ok(!("terminalPresets" in response.general));
    assert.ok(!("bots" in response.personalization));
  }
  assert.deepEqual(read.personalization.defaultRole, { id: "custom" });
  assert.deepEqual(f.settings.ai.apiKeys, before.ai.apiKeys);
  assert.deepEqual(f.settings.providerProfiles, before.providerProfiles);
  assert.deepEqual(f.settings.terminalPresets, before.terminalPresets);
  assert.equal(updated.general.ai.modelByProvider.openai, "test-model");
  assert.equal(updated.general.voice.dictationProvider, before.voice.dictationProvider);
  assert.equal(updated.general.lifecycle.launchAtLogin, true);
  assert.equal(updated.general.lifecycle.keepRunningInBackground, before.lifecycle.keepRunningInBackground);
  assert.equal(updated.general.terminalQuickLaunchDefaults.target, before.terminalQuickLaunchDefaults.target);
  assert.equal(updated.personalization.defaultRole?.id, "developer");
  // The tools expose only the role id, so the experience is read from the id.
  const role = updated.personalization.defaultRole;
  assert.ok(role);
  assert.equal(defaultExperience(role), "developer");
  assert.equal(updated.personalization.workspaceRoles.w.id, "designer");
});

test("a window cannot send integration credentials and the response filter also drops legacy fields", async () => {
  const safe = await noraFixture().deps.settings.read();
  const local = { ...safe.local, githubToken: "private", gitlabToken: "private", vercelToken: "private",
    gitlabHost: "private", futureCredential: "private" };
  const appearance = { ...safe.appearance, userDisplayName: "private" };
  assert.equal(windowSettingsReplySchema.safeParse({ id: "test", status: "success", settings: { appearance, local } }).success, false);
  assert.deepEqual(agentSettingsSchema.parse({ ...safe, appearance, local }), safe);
});

test("settings reject malformed stored preferences without returning validation details", async () => {
  const f = noraFixture();
  Object.assign(f.settings.ai, { preferredProvider: "private-fixture-value" });
  await assert.rejects(f.deps.settings.read(), { message: "Nora could not read the available preferences." });
});
