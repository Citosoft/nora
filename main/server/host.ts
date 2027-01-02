import { mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AppSettingsStore } from "@main/appSettingsStore";
import { createTurnAttachmentReader } from "@main/helpers/composerAttachments";
import { openNativeRuntime } from "@main/helpers/nativeRuntime";
import { createSettingsUpdates } from "@main/helpers/settingsUpdates";
import { createWorkspaceRuntimePorts } from "@main/helpers/workspaceRuntimePorts";
import { createStoredInbox } from "@main/inbox/storedService";
import { configureNoraRoot, getAppSettingsPath, getNoraRoot, getPersonalWorkspaceDir, getProjectsIndexPath, getRecentProjectsPath,
  getSessionsIndexPath, getStateDir, getToolConfigPath, getUserDataDirectory } from "@main/noraPaths";
import { Orchestrator } from "@main/orchestrator";
import { isPersonalWorkspace } from "@shared/personalization/workspaces";
import type { NativeRuntime } from "@main/types/native-runtime/runtime.types";
import type { ServerHost, ServerHostOptions } from "@main/types/server/host.types";
import { createBotAllowance } from "@main/remote-access/botAllowance";
import { resolveFolder } from "@main/remote-access/workspace-setup/browseFolders";
import type { ProjectSummary } from "@shared/appTypes";
import { openLocalSoftwareUpdates } from "@main/software-updates/local";
import { createKeyFileCodecs } from "./keyFileCodec";
import { keyFilePath } from "./paths";
import { openSelfUpdate } from "./selfUpdate";
import { createServerRemoteAccess } from "./remoteAccess";

const ignore = (): void => {};
const needsScreen = async (): Promise<never> => { throw new Error("This is not available on a server."); };

/** The runtime without a desktop: no window, browser, desktop control or keychain. Everything else is the desktop's own code. */
export async function openServerHost({ directory, version }: ServerHostOptions): Promise<ServerHost> {
  configureNoraRoot(directory);
  await mkdir(getStateDir(), { recursive: true, mode: 0o700 });
  await mkdir(getUserDataDirectory(), { recursive: true, mode: 0o700 });
  const codecs = createKeyFileCodecs(keyFilePath(directory));
  const settingsStore = new AppSettingsStore(getAppSettingsPath(), codecs.standard);
  let settings = await settingsStore.load();
  const settingsUpdates = createSettingsUpdates({ read: () => settings, save: async (next) => { settings = await settingsStore.save(next); return settings; }, onSaved: ignore });

  const botAllowance = createBotAllowance(getStateDir(), Date.now);
  let runtime: NativeRuntime | null = null;
  const opened = (): NativeRuntime => { if (!runtime) throw new Error("The server is still starting."); return runtime; };
  const orchestrator = new Orchestrator({
    recentProjectsPath: getRecentProjectsPath(), toolConfigPath: getToolConfigPath(),
    projectsIndexPath: getProjectsIndexPath(), sessionsIndexPath: getSessionsIndexPath(),
    isPersonalWorkspace: (rootPath, id) => runtime ? isPersonalWorkspace(runtime.personalization.state().workspaces, { id, rootPath }) : false
  });
  const services = orchestrator.createServices();
  await orchestrator.initialize();
  runtime = await openNativeRuntime({
    ...createWorkspaceRuntimePorts({ services, personalization: () => opened().personalization }),
    secretCodecs: codecs, noraRoot: getNoraRoot(), stateDirectory: getStateDir(), personalDirectory: getPersonalWorkspaceDir(),
    attachments: createTurnAttachmentReader(getUserDataDirectory()),
    readSettings: () => settings, updateSettings: settingsUpdates.update,
    chooseFolder: async () => null, openFolder: needsScreen, openExternal: needsScreen,
    onSettingsChanged: ignore, onRoutinesChanged: ignore, botsPaused: botAllowance.paused, onConnectorsChanged: () => inbox.refreshConnectors(), onConnectorAuthPromptsChanged: ignore,
    onSecretPromptsChanged: ignore, onSecretVaultChanged: ignore, onAppsChanged: ignore, onAppData: ignore, onAppBuildStep: ignore,
    onAppAlertsChanged: () => inbox.refreshAlerts()
  });
  const { host, personalization, routines, connectors, connectorAuthPrompts, apps } = runtime;
  const inbox = createStoredInbox({ host, stateDirectory: getStateDir(), projectIds: () => [], listWorkflowRuns: async () => [],
    workspaceForProject: (projectId) => personalization.state().workspaces.find((entry) => entry.id === projectId)?.id ?? null,
    connectors: () => connectors.list(), alerts: () => apps.activeAlerts() });
  const stopInbox = inbox.start();
  /** Nobody is looking at a server's own selection, so a folder is opened as well as added, which worktrees need. */
  const openProject = async (folder: string): Promise<ProjectSummary> => {
    await services.workspace.selectProject(folder);
    const { project } = services.snapshot.getSnapshot();
    if (!project) throw new Error("The folder could not be opened.");
    await personalization.request({ kind: "register-workspace", projectId: project.id });
    return project;
  };
  const software = openLocalSoftwareUpdates({ onUpdated: () => services.tooling.refreshCatalog({ force: true, awaitDetection: true }), runtime: () => personalization });
  const selfUpdate = openSelfUpdate(version);
  if (selfUpdate) software.attachApp(selfUpdate);
  const remoteAccess = createServerRemoteAccess({ directory: getStateDir(), attachmentDirectory: getUserDataDirectory(), runtimeVersion: version, name: os.hostname(),
    credentialCodec: codecs.strict({ unavailable: "The server's key file is unavailable.", locked: "The server's key file is unavailable.",
      unreadable: "The saved connection could not be unlocked. Unlink this server, then link it again." }),
    addFolder: async (folder) => (await openProject(folder)).id,
    host, inbox, boot: () => personalization.state(), management: personalization, routines, connectors: { connectors, prompts: connectorAuthPrompts }, botAllowance, providerUsage: (kind) => services.tooling.getToolUsage(kind),
    software });

  return {
    handlers: {
      status: async () => {
        const boot = personalization.state();
        const view = remoteAccess.view();
        return { version, directory, name: view?.runtime?.name ?? null, linked: view !== null, connection: view?.status ?? null,
          workspaces: boot.workspaces.map(({ name, workspace }) => ({ name, path: workspace.path })), agents: boot.providers.map((provider) => provider.label) };
      },
      identity: () => remoteAccess.describe(),
      offer: () => remoteAccess.offer(),
      link: async ({ link }) => {
        // Threads need a role. One already chosen here is kept.
        if (!settings.personalization.defaultRole) await personalization.request({ kind: "onboard", role: link.role });
        await remoteAccess.link(link);
        return null;
      },
      unlink: async () => { await remoteAccess.unlink(); return null; },
      "add-project": async ({ path: requested }) => {
        const { name, rootPath } = await openProject(await resolveFolder(path.resolve(requested), os.homedir()));
        return { name, path: rootPath };
      }
    },
    start: () => remoteAccess.start(),
    async shutdown() {
      await remoteAccess.shutdown();
      stopInbox();
      await opened().shutdown();
      orchestrator.disposeAllRuntimeSessions();
    }
  };
}
