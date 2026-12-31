import { effectiveExperience } from "@shared/personalization/experience";
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { ExecutionCommandError } from "@main/execution/errors";
import { personalizationErrorMessage } from "@main/personalization/errorMessage";
import { PersonalizationService } from "@main/personalization/service";
import { nativeCapabilities } from "@main/execution/providerCapabilities";
import { readPersonalization } from "@shared/personalization/settings";
import { personalizationRequestSchema } from "@shared/personalization/gateway";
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

test("clearing chat activity touches only that chat's marker, never moves back and survives a settings read", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {} });
  const before = structuredClone(settings);
  const clear = (conversationId: string, through: string) => service.request({ kind: "clear-chat-activity", conversationId, through });
  await clear("chat", "2026-11-20T10:00:00.000Z");
  await clear("chat", "2026-11-10T10:00:00.000Z");
  await clear("other", "2026-11-05T10:00:00.000Z");
  const chatActivityClears = { chat: "2026-11-20T10:00:00.000Z", other: "2026-11-05T10:00:00.000Z" };
  assert.deepEqual(settings, { ...before, personalization: { ...before.personalization, chatActivityClears } });
  assert.deepEqual(readPersonalization(settings.personalization).chatActivityClears, chatActivityClears);
});

test("never hiding chat activity is a saved choice rather than a missing one", () => {
  const { personalization } = DEFAULT_APP_SETTINGS;
  assert.equal(threadPreferences(personalization).hideActivityAfterDays, 7);
  assert.equal(threadPreferences({ ...personalization, threads: { hideActivityAfterDays: null } }).hideActivityAfterDays, null);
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

test("Nora's approval setting validates the current account and policy, persists, and resets independently", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const account = { kind: "claude", instanceId: "local" } as const;
  settings.personalization.threadModel = { ...account, model: "opus" };
  const other = { ...account, instanceId: "work", policyId: "ask" };
  settings.personalization.noraChatPermissions = [other];
  const before = structuredClone(settings.personalization);
  const personal: NativeWorkspace = { id: "personal", name: "Personal", kind: "personal", workspace: {
    projectId: "personal", environmentId: "local", checkoutId: "checkout", path: "/personal", branch: "", access: "write" } };
  const catalog: WorkspaceCatalog = { list: () => [personal], registrations: () => [], async bindProject() { throw new Error("unused"); },
    async setProjectCheckouts() { return false; }, async ensurePersonal() { return personal; }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [{ ...account, label: "Claude", reportsMcp: false }], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {},
      async providerCatalog() { return { status: "available", catalog: { ...account, authentication: "present", capabilities: nativeCapabilities,
        models: [], policies: [{ id: "ask", label: "Ask" }, { id: "auto", label: "Auto" }] } }; } });
  const save = (policyId: string | null, instanceId = "local") => service.request(personalizationRequestSchema.parse({
    kind: "set-nora-chat-permission", workspaceId: personal.id, permission: { ...account, instanceId, policyId }
  }));
  await assert.rejects(save("auto", "other"), /provider changed/);
  await assert.rejects(save("unsupported"), /no longer available/);
  assert.deepEqual(settings.personalization, before);
  await save("auto");
  assert.deepEqual(readPersonalization(settings.personalization), { ...before, noraChatPermissions: [other, { ...account, policyId: "auto" }] });
  await save(null);
  assert.deepEqual(readPersonalization(settings.personalization), { ...before, noraChatPermissions: [other, { ...account, policyId: null }] });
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

test("welcome-nora greets once, and only when a signed-in runtime and the Personal workspace exist", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const personal: NativeWorkspace = { id: "personal", name: "Personal", kind: "personal", workspace: {
    projectId: "personal", environmentId: "local", checkoutId: "checkout", path: "/personal", branch: "", access: "write" } };
  let workspaces: NativeWorkspace[] = [];
  const catalog: WorkspaceCatalog = { list: () => workspaces, registrations: () => [], async bindProject() { throw new Error("unused"); }, async setProjectCheckouts() { return false; },
    async ensurePersonal() { return personal; }, async addFolder() { return personal; } };
  const greeted: string[] = [];
  let authentication: "required" | "present" = "required";
  const claude = { kind: "claude" as const, instanceId: "claude", label: "Claude", reportsMcp: true };
  const service = (providers: readonly (typeof claude)[]) => new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers, cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {}, welcomeNora: (workspace) => { greeted.push(workspace.id); },
      async providerCatalog(kind, instanceId) { return { status: "available", catalog: { kind, instanceId, authentication, capabilities: nativeCapabilities, models: [], policies: [] } }; } });

  await service([claude]).request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, [], "no Personal workspace yet");
  workspaces = [personal];
  await service([]).request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, [], "no runtime to answer yet");
  const ready = service([claude]);
  await ready.request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, [], "nobody is signed in to answer yet");
  assert.equal(settings.personalization.noraWelcomedAt, undefined, "a skipped greeting stays retryable");

  authentication = "present";
  await ready.request({ kind: "welcome-nora" });
  await ready.request({ kind: "welcome-nora" });
  assert.deepEqual(greeted, ["personal"]);
  assert.ok(settings.personalization.noraWelcomedAt);
});

test("register-workspace reports an actionable unavailable error for non-local workspaces", async () => {
  let settings = structuredClone(DEFAULT_APP_SETTINGS);
  const catalog: WorkspaceCatalog = { list: () => [], registrations: () => [], async bindProject() { throw new Error("unused"); },
    async setProjectCheckouts() { return false; }, async ensurePersonal() { throw new Error("unused"); }, async addFolder() { throw new Error("unused"); } };
  const service = new PersonalizationService({ read: () => settings, async update(change) { settings = change(settings); return settings; } }, catalog,
    { environmentId: "local", providers: [], cursor: () => 0, async chooseFolder() { return null; }, async openFolder() {}, resolveProject: () => null });

  await assert.rejects(
    service.request({ kind: "register-workspace", projectId: "ssh-project-1" }),
    (error: unknown) => {
      assert.ok(error instanceof ExecutionCommandError);
      assert.equal(error.code, "unavailable");
      assert.equal(personalizationErrorMessage(error, "register-workspace"), error.message);
      assert.doesNotMatch(personalizationErrorMessage(error, "register-workspace"), /save this setup/);
      return true;
    }
  );
});
