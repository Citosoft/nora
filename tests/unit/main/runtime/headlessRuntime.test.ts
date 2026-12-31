import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { openNativeRuntime } from "@main/helpers/nativeRuntime";
import { createSettingsOperations } from "@main/nora-tools/operations/settings";
import { configureNoraRoot, getNoraRoot, getPersonalWorkspaceDir, getStateDir } from "@main/noraPaths";
import type { SecretCodec } from "@main/types/secretEncryption.types";
import type { NativeRuntime, NativeRuntimeOptions } from "@main/types/native-runtime/runtime.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import { DEFAULT_APP_SETTINGS, type AppSettings, type ProjectSummary } from "@shared/appTypes";
import { DEFAULT_THREAD_PREFERENCES } from "@shared/personalization/threads";
import { ProviderDouble } from "../execution/providerDouble";

const codec: SecretCodec = { encrypt: (secret) => secret, decrypt: (stored) => stored };
const noop = (): void => {};
type HeadlessOptions = { defaultRole?: RoleSelection | null; activateWorkspace?: NativeRuntimeOptions["activateWorkspace"] };
const AT = "2026-01-01T00:00:00.000Z";
const folderProject = (id: string, rootPath: string): ProjectSummary => ({ id, name: "Project", rootPath, versionControl: "none", gitCommonDir: "", baseBranch: "",
  framework: null, platform: "linux", createdAt: AT, updatedAt: AT, lastOpenedAt: AT });

/** Opens the runtime the way a host without Electron would: no window, browser, desktop control or keychain. */
async function openHeadless(projects: ProjectSummary[], { defaultRole = null, activateWorkspace = async () => {} }: HeadlessOptions = {}): Promise<NativeRuntime> {
  // Titles and memory reviews would otherwise call a real model.
  let settings: AppSettings = { ...structuredClone(DEFAULT_APP_SETTINGS) };
  settings.personalization = { ...settings.personalization, defaultRole, threads: { ...DEFAULT_THREAD_PREFERENCES, automaticTitles: false, automaticMemory: false } };
  return openNativeRuntime({
    secretCodecs: { standard: codec, strict: () => codec },
    noraRoot: getNoraRoot(), stateDirectory: getStateDir(), personalDirectory: getPersonalWorkspaceDir(),
    attachments: { resolve: async () => null, encodeImage: async () => null },
    readSettings: () => settings, updateSettings: async (change) => { settings = change(settings); return settings; },
    onSettingsChanged: noop, projects: () => projects, projectCheckouts: () => [],
    activateWorkspace, chooseFolder: async () => null, openFolder: async () => {}, openExternal: async () => {},
    onRoutinesChanged: noop, onConnectorsChanged: noop, onConnectorAuthPromptsChanged: noop, onSecretPromptsChanged: noop, onSecretVaultChanged: noop,
    onAppsChanged: noop, onAppData: noop, onAppBuildStep: noop, onAppAlertsChanged: noop
  });
}

async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 500 && !condition(); attempt++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(condition(), "timed out waiting for the runtime");
}

/** Keeps each test's state in its own directory, and closes what it opened. */
async function headlessDirectory(t: TestContext, opened: () => NativeRuntime | null): Promise<string> {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "nora-headless-")));
  const previousRoot = getNoraRoot();
  t.after(async () => { await opened()?.shutdown(); configureNoraRoot(previousRoot); await rm(directory, { recursive: true, force: true }); });
  configureNoraRoot(join(directory, "nora"));
  await mkdir(getStateDir(), { recursive: true });
  return directory;
}

test("the runtime runs and keeps a thread under plain Node", async (t) => {
  assert.equal(process.versions.electron, undefined);
  let open: NativeRuntime | null = null;
  const directory = await headlessDirectory(t, () => open);
  const rootPath = join(directory, "project");
  await mkdir(rootPath);
  const project = folderProject("project", rootPath);

  open = await openHeadless([project]);
  const provider = new ProviderDouble();
  open.host.adoptProvider(provider);
  const workspace = open.catalog.list().find((entry) => entry.id === project.id)?.workspace;
  assert.ok(workspace);
  await open.host.execute({ kind: "create", commandId: "create", conversationId: "thread", title: "Server thread", parentId: null,
    provider: { kind: "codex", instanceId: "account-a", model: "test", reasoning: null, permissionPolicy: "default" }, workspace });
  await open.host.execute({ kind: "submit", commandId: "submit", conversationId: "thread", runId: "run", instruction: "Work" });
  await until(() => provider.active.size === 1);
  provider.finish([...provider.active.keys()][0], "completed");
  const runState = () => open?.host.summaries().find((entry) => entry.conversation.id === "thread")?.latestRun?.state;
  await until(() => runState() === "completed");

  const status = await open.computerUse.getStatus();
  assert.equal(status.driverAvailable, false);

  await open.shutdown();
  open = null;
  open = await openHeadless([project]);
  assert.equal(runState(), "completed");
});

test("the runtime opens the personal workspace when a role is chosen but no workspaces are left", async (t) => {
  let open: NativeRuntime | null = null;
  await headlessDirectory(t, () => open);
  const projects: ProjectSummary[] = [];
  open = await openHeadless(projects, { defaultRole: { id: "developer" }, activateWorkspace: async (path) => { projects.push(folderProject("personal", path)); } });
  assert.equal(projects.length, 1);
  assert.ok(open.catalog.list().some((entry) => entry.workspace.path === projects[0].rootPath));
});

test("a host without a window reads its own settings and refuses window ones before saving", async () => {
  let settings: AppSettings = structuredClone(DEFAULT_APP_SETTINGS);
  let saves = 0;
  const operations = createSettingsOperations({ boot: () => { throw new Error("unused"); }, readSettings: () => settings,
    updateSettings: async (change) => { saves++; settings = change(settings); return settings; }, onSettingsChanged: noop });
  const read = await operations.read();
  assert.equal(read.appearance, undefined);
  assert.equal(read.syncEnabled, undefined);
  await assert.rejects(operations.update({ threads: { automaticTitles: false }, appearance: { themeMode: "dark" } }), /not available on this computer/);
  await assert.rejects(operations.update({ syncEnabled: true }), /not available on this computer/);
  assert.equal(saves, 0);
  assert.equal((await operations.update({ threads: { automaticTitles: false } })).threads.automaticTitles, false);
});
