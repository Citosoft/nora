import { effectiveExperience } from "@shared/personalization/experience";
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { PersonalizationService } from "@main/personalization/service";
import type { WorkspaceCatalog } from "@main/types/personalization/services.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { threadPreferences, DEFAULT_THREAD_PREFERENCES } from "@shared/personalization/threads";
import { threadPreferencesPatchSchema } from "@shared/personalization/contracts";

test("thread preference patches merge independently and retain existing settings", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  assert.deepEqual(threadPreferences(settings.personalization), DEFAULT_THREAD_PREFERENCES);
  await Promise.all([service.request({ kind: "set-thread-preferences", patch: { followUp: "steer", automaticTitles: false } }),
    service.request({ kind: "set-thread-preferences", patch: { settleAfterDays: 7, claudeAutoCompactTokens: 300_000 } })]);
  const value = threadPreferences(service.state().personalization);
  assert.equal(value.followUp, "steer"); assert.equal(value.automaticTitles, false);
  assert.equal(value.settleAfterDays, 7); assert.equal(value.claudeAutoCompactTokens, 300_000);
  assert.equal(value.toolOutputBudget, "compact");
  await service.request({ kind: "set-thread-preferences", patch: { toolOutputBudget: "provider-default" } });
  assert.equal(threadPreferences(service.state().personalization).toolOutputBudget, "provider-default");
  assert.equal(threadPreferencesPatchSchema.safeParse({ toolOutputBudget: "unsupported" }).success, false);
  assert.equal(threadPreferencesPatchSchema.safeParse({ claudeAutoCompactTokens: 99 }).success, false);
  assert.equal(threadPreferencesPatchSchema.safeParse({ settleAfterDays: 0 }).success, false);
});

test("idle compaction defaults to suggestion and opt-in preferences persist independently of roles", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  settings.personalization.defaultRole = { id: "developer" };
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  assert.equal(service.state().personalization.idleCompaction ?? "suggest", "suggest");
  await service.request({ kind: "set-idle-compaction", mode: "before-expiry" });
  assert.equal(service.state().personalization.idleCompaction, "before-expiry");
  await service.request({ kind: "set-role", workspaceId: null, role: { id: "research" } });
  assert.equal(service.state().personalization.idleCompaction, "before-expiry");
  await service.request({ kind: "set-idle-compaction", mode: "off" });
  assert.equal(settings.personalization.idleCompaction, "off");
  assert.equal(settings.personalization.defaultRole?.id, "research");
});

test("onboarding retries provision before settings, preserves explicit preferences and serializes role updates", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  settings.confirmSplitViewDelete = false; settings.preferredAgentToolId = "my-tool";
  const personal: NativeWorkspace = { id: "personal", name: "Personal", kind: "personal", workspace: {
    projectId: "personal", environmentId: "local", checkoutId: "checkout", path: "/personal", branch: "", access: "write" } };
  let provisioned = false, fail = true;
  const catalog: WorkspaceCatalog = { list: () => provisioned ? [personal] : [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { if (fail) throw new Error("Storage unavailable"); provisioned = true; return personal; },
    async addFolder() { return personal; } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 7, async chooseFolder() { return null; }, async openFolder() {} });
  await assert.rejects(service.request({ kind: "onboard", role: { id: "writing" } }), /Storage unavailable/);
  assert.equal(settings.personalization.defaultRole, null);
  fail = false;
  const state = await service.request({ kind: "onboard", role: { id: "writing" } });
  assert.equal(effectiveExperience(state.personalization), "work");
  assert.equal(state.cursor, 7); assert.equal(state.workspaces.length, 1);
  assert.equal(service.state().personalization.defaultRole?.id, "writing");
  assert.equal(settings.confirmSplitViewDelete, false); assert.equal(settings.preferredAgentToolId, "my-tool");
  await Promise.all([
    service.request({ kind: "set-role", workspaceId: "personal", role: { id: "research" } }),
    service.request({ kind: "set-role", workspaceId: null, role: { id: "developer" } })
  ]);
  assert.equal(settings.personalization.workspaceRoles.personal.id, "research");
  assert.equal(effectiveExperience(settings.personalization), "developer");
  await service.request({ kind: "set-role", workspaceId: "personal", role: { id: "writing" } });
  assert.equal(effectiveExperience(service.state().personalization), "developer");
  assert.equal(service.state().personalization.defaultRole?.id, "developer");
  await service.request({ kind: "set-role", workspaceId: "personal", role: null });
  assert.deepEqual(settings.personalization.workspaceRoles, {});
  await assert.rejects(service.request({ kind: "set-role", workspaceId: "missing", role: { id: "general" } }), /existing workspace/);
  await assert.rejects(service.request({ kind: "set-role", workspaceId: null, role: null }), /app default/);
});

test("refresh-providers replaces the offered providers with a fresh discovery", async () => {
  const settings = structuredClone(DEFAULT_APP_SETTINGS);
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  let discoveries = 0;
  const installs: string[] = [];
  const service = new PersonalizationService({ read: () => settings, async update(change) { return change(settings); } }, catalog, {
    environmentId: "local", cursor: () => 0, providers: [{ kind: "claude", instanceId: "local", label: "Claude", reportsMcp: true }],
    async installProvider(kind) { installs.push(kind); },
    async refreshProviders() { discoveries++; return [{ kind: "claude", instanceId: "local", label: "Claude", reportsMcp: true }, { kind: "grok", instanceId: "local", label: "Grok Build", reportsMcp: false }]; },
    async chooseFolder() { return null; }, async openFolder() {} });
  assert.deepEqual(service.state().providers.map((provider) => provider.kind), ["claude"]);
  assert.deepEqual((await service.request({ kind: "refresh-providers" })).providers.map((provider) => provider.kind), ["claude", "grok"]);
  assert.deepEqual((await service.request({ kind: "boot" })).providers.map((provider) => provider.kind), ["claude", "grok"], "boot keeps the refreshed list");
  assert.equal(discoveries, 1);
  await service.request({ kind: "install-provider", provider: "codex" });
  assert.deepEqual(installs, ["codex"]);
  assert.equal(discoveries, 2);
});

test("set-thread-model saves, replaces and clears the new-thread default without touching other preferences", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  settings.personalization.defaultRole = { id: "developer" };
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  const state = await service.request({ kind: "set-thread-model", model: { kind: "claude", instanceId: "local", model: "opus" } });
  assert.deepEqual(state.personalization.threadModel, { kind: "claude", instanceId: "local", model: "opus" });
  await service.request({ kind: "set-thread-model", model: { kind: "codex", instanceId: "local", model: "gpt" } });
  assert.equal(settings.personalization.threadModel?.kind, "codex");
  await service.request({ kind: "set-thread-model", model: null });
  assert.equal("threadModel" in settings.personalization, false);
  assert.equal(settings.personalization.defaultRole?.id, "developer");
});

test("set-thread-model with the nora-chat target saves and clears Nora's chat model apart from the new-thread default", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  settings.personalization.threadModel = { kind: "claude", instanceId: "local", model: "opus" };
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  await service.request({ kind: "set-thread-model", target: "nora-chat", model: { kind: "codex", instanceId: "local", model: "gpt" } });
  assert.deepEqual(settings.personalization.noraChatModel, { kind: "codex", instanceId: "local", model: "gpt" });
  assert.equal(settings.personalization.threadModel?.kind, "claude");
  await service.request({ kind: "set-thread-model", target: "nora-chat", model: null });
  assert.equal("noraChatModel" in settings.personalization, false);
  assert.equal(settings.personalization.threadModel?.kind, "claude");
});

test("set-favorite-model adds and removes favourites and drops the field once empty", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  const opus = { kind: "claude" as const, instanceId: "local", model: "opus" };
  const state = await service.request({ kind: "set-favorite-model", model: opus, favorite: true });
  assert.deepEqual(state.personalization.favoriteModels, [opus]);
  await service.request({ kind: "set-favorite-model", model: opus, favorite: false });
  assert.equal("favoriteModels" in settings.personalization, false);
});

test("sync-checkouts registers the project's worktrees; background syncs publish only when they change", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const calls: Array<{ projectId: string; paths: readonly string[] }> = [];
  let changed = true;
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); },
    async setProjectCheckouts(projectId, paths) { calls.push({ projectId, paths }); return changed; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {},
      projectCheckouts: (projectId) => projectId === "shell" ? ["/repo/worktrees/a"] : [] });
  await service.request({ kind: "sync-checkouts", projectId: "shell" });
  assert.deepEqual(calls, [{ projectId: "shell", paths: ["/repo/worktrees/a"] }]);
  let published = 0;
  service.subscribe(() => { published += 1; });
  await service.syncCheckouts("shell");
  assert.equal(published, 1);
  changed = false;
  await service.syncCheckouts("shell");
  assert.equal(published, 1);
});

test("welcome-nora greets once, and only when a runtime and the Personal workspace exist", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const personal: NativeWorkspace = { id: "personal", name: "Personal", kind: "personal", workspace: {
    projectId: "personal", environmentId: "local", checkoutId: "checkout", path: "/personal", branch: "", access: "write" } };
  let workspaces: NativeWorkspace[] = [];
  const catalog: WorkspaceCatalog = { list: () => workspaces, registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { return personal; }, async addFolder() { return personal; } };
  const greeted: string[] = [];
  const claude = { kind: "claude" as const, instanceId: "claude", label: "Claude", reportsMcp: true };
  const service = (providers: readonly (typeof claude)[]) => new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers, cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {}, welcomeNora: (workspace) => { greeted.push(workspace.id); } });

  await service([claude]).request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, [], "no Personal workspace yet");
  workspaces = [personal];
  await service([]).request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, [], "no runtime to answer yet");
  assert.equal(settings.personalization.noraWelcomedAt, undefined, "a skipped greeting stays retryable");

  const ready = service([claude]);
  await ready.request({ kind: "welcome-nora" });
  await ready.request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, ["personal"]);
  assert.ok(settings.personalization.noraWelcomedAt);
});
