// Install fatal error handlers before loading startup dependencies.
import { setMainProcessErrorReporter } from "./helpers/mainProcessErrors";
import { createDesktopAnalytics } from "./helpers/analytics/desktop";
import { runtimeConfigPath } from "./helpers/runtimeConfig";
import { registerAnalyticsIpc } from "./ipc/registerAnalyticsIpc";
import type { AnalyticsService } from "./types/analytics/analytics.types";
import { createAppInstallRequests } from "./apps/installRequests";
import { APP_INSTALL_SCHEME } from "@shared/apps/installLink";
import { appsInstallRequestedChannel } from "@shared/apps/gateway";
import { createDesktopRemoteAccess } from "./remote-access/desktop";
import { createTurnAttachmentReader } from "./helpers/composerAttachments";
import { registerRemoteAccessIpc } from "./ipc/registerRemoteAccessIpc";
import { registerOrganizationIpc } from "./ipc/registerOrganizationIpc";
import { createDesktopOrganizations } from "./org-server/desktop";
import { startOrgUsage } from "./org-server/usage/runtime";
import type { OrgUsageRuntime } from "./types/org-server/usage.types";
import { createOrgApprovalsCoordinator } from "./org-server/approvals";
import { createSharedThreadLinksStore } from "./org-server/threadLinksStore";
import { createOrgThreadsCoordinator } from "./org-server/threads";
import type { OrgThreadsCoordinator } from "./types/org-server/threads.types";
import { createOrgPolicyEnforcer } from "./org-server/policy";
import { createInviteLinkRequests } from "./org-server/inviteRequests";
import { parseApprovalAppLink } from "@shared/org-server/approvalLinks";
import { parseThreadAppLink } from "@shared/org-server/threadLinks";
import { organizationChangedChannel, organizationEventChannel } from "@shared/org-server/gateway";
import type { OrganizationService } from "./types/org-server/service.types";
import { remoteRuntimesChangedChannel, remoteTerminalEventChannel } from "@shared/remote-access/remoteRuntimes";
import { createLocalEndpoint } from "@main/execution/localEndpoint";
import { createDesktopRemoteRuntimes } from "@main/remote-runtimes/desktop";
import { registerSoftwareIpc } from "@main/ipc/registerSoftwareIpc";
import { openLocalSoftwareUpdates } from "@main/software-updates/local";
import { desktopAppUpdates } from "@main/software-updates/desktopApp";
import type { SoftwareUpdates } from "@main/types/software-updates/service.types";
import { registerRemoteRuntimesIpc } from "@main/ipc/registerRemoteRuntimesIpc";
import type { RemoteRuntimesService } from "@main/types/remote-runtimes/service.types";
import { remoteAccessChangedChannel } from "@shared/remote-access/gateway";
import { createDesktopLifecycle } from "./helpers/desktop-lifecycle/desktopLifecycle";
import { createLoginItemAdapter } from "./helpers/desktop-lifecycle/loginItem";
import { createSleepBlocker } from "./helpers/desktop-lifecycle/sleepBlocker";
import { createElectronTrayFactory } from "./helpers/desktop-lifecycle/electronTray";
import { countActiveWork } from "./helpers/desktop-lifecycle/activeWork";
import { createQuitConfirmation } from "./helpers/desktop-lifecycle/quitConfirmation";
import { showElectronQuitPrompt } from "./helpers/desktop-lifecycle/electronQuitPrompt";
import type { RemoteAccessService } from "./types/remote-access/service.types";
import { mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import { findEffectiveBot } from "@shared/bots/catalog";
import { registerWindowSettingsIpc } from "./ipc/registerWindowSettingsIpc";
import { createWindowSettingsPort } from "./helpers/windowSettingsPort";
import { WINDOW_SETTINGS_CHANNELS } from "@shared/nora-tools/windowSettings";
import { APP_SHORT_NAME } from "@shared/appMeta";
import { createPersonalApprovals } from "./loops/personalApprovals";
import { workflowRunPlacement } from "./loops/launchRun";
import { projectWorkspace } from "./orchestrator/projectWorkspace";
import { APP_RUNTIME_SETTINGS } from "@shared/constants/appRuntimeSettings";
import type {
  AnalyticsRuntimeConfig,
  AppSettings,
  AppState,
  ImportBrowserImagePayload,
  WriteWorkspaceFilePayload
} from "@shared/appTypes";
import { randomUUID } from "node:crypto";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { app, BrowserWindow, session, dialog, ipcMain, nativeTheme, powerSaveBlocker, shell } from "electron";
import type { WindowCornerMode, WindowState } from "@shared/ipc/types/systemGateway.types";
import { resolveMainWindowFrameConfig } from "./helpers/windowFrame";
import { createWindowGlassController, getInitialWindowGlassOptions } from "./helpers/windowGlass";
import { openOutputFileWithSystem } from "@main/helpers/openOutputFileWithSystem";
import { openNativeRuntime } from "./helpers/nativeRuntime";
import { createWorkspaceRuntimePorts } from "./helpers/workspaceRuntimePorts";
import { withMainOwnedSettings } from "./helpers/mainOwnedSettings";
import { createWindowStartup } from "./helpers/windowStartup";
import { createAccountRuntime } from "./account/runtime";
import { resolveAccountScheme } from "./account/assets";
import { createMcpAppFrames } from "./helpers/mcpAppFrames";
import { registerAccountIpc } from "./ipc/registerAccountIpc";
import { registerSettingsSyncIpc } from "./ipc/registerSettingsSyncIpc";
import { createSettingsSyncService } from "./settings-sync/service";
import { createSettingsUpdates } from "./helpers/settingsUpdates";
import { SYNC_CHANNELS } from "@shared/settings-sync/contracts";
import { createAppShutdown } from "./helpers/appShutdown";
import { registerConversationIpc } from "./ipc/registerConversationIpc";
import { registerHtmlPreviewIpc } from "./ipc/registerHtmlPreviewIpc";
import { registerSlashCommandsIpc } from "./ipc/registerSlashCommandsIpc";
import { registerPersonalizationIpc } from "./ipc/registerPersonalizationIpc";
import { registerBotHomeIpc } from "./ipc/registerBotHomeIpc";
import { registerBotMemoryIpc } from "./ipc/registerBotMemoryIpc";
import { createHomeTriage } from "./focus/triage";
import { createExtraSignalCollector } from "./focus/sources/collectSignals";
import { electronSecretCodecs } from "./helpers/secretEncryption";
import { createCuaComputerUseDriver } from "./computer-use/cuaDriver";
import { readSystemPermissions } from "./computer-use/systemPermissions";
import { registerHomeFocusIpc } from "./ipc/registerHomeFocusIpc";
import { registerCalendarIpc } from "./ipc/registerCalendarIpc";
import { createCalendarService } from "./calendar/calendarService";
import { googleCalendarProvider } from "./calendar/googleCalendarProvider";
import { registerBotRoutineIpc } from "./ipc/registerBotRoutineIpc";
import { registerConnectorIpc } from "./ipc/registerConnectorIpc";
import { registerConnectorAuthPromptIpc } from "./ipc/registerConnectorAuthPromptIpc";
import { registerComputerUseIpc } from "./ipc/registerComputerUseIpc";
import { registerObsidianIpc } from "./ipc/registerObsidianIpc";
import { createBrowserCdpService } from "./browser/browserCdpService";
import {
  computerUseBrowserActivityChannel,
  computerUseBrowserPauseChangedChannel,
  computerUseCloseBrowserTabChannel,
  computerUseOpenBrowserTabChannel,
  computerUsePromptsChangedChannel,
  computerUseStatusChangedChannel
} from "@shared/computer-use/contracts";
import { registerAppsIpc } from "./ipc/registerAppsIpc";
import { registerTaskImportIpc } from "./ipc/registerTaskImportIpc";
import { createAppFileDialogs } from "./apps/appFileDialogs";
import { appsBuildingChannel, appsChangedChannel, appsDataChannel } from "@shared/apps/gateway";
import { taskImportSourcesChangedChannel } from "@shared/tasks/importSources";
import { connectorsChangedChannel } from "@shared/connectors/gateway";
import { connectorAuthPromptsChangedChannel } from "@shared/connectors/authPrompt";
import { registerSecretIpc } from "./ipc/registerSecretIpc";
import { secretPromptsChangedChannel, secretVaultChangedChannel } from "@shared/secrets/gateway";
import { registerChatBranchIpc } from "./ipc/registerChatBranchIpc";
import { registerDirectContextIpc } from "./ipc/registerDirectContextIpc";
import { botHomeChangedChannel } from "@shared/bots/homeGateway";
import { botRoutinesChangedChannel } from "@shared/bots/routines/gateway";
import { effectiveBots } from "@shared/bots/catalog";
import { createComputerInboxFeed } from "./inbox/computers";
import { startInboxRuntime } from "./inbox/runtime";
import { registerInboxIpc } from "./ipc/registerInboxIpc";
import type { InboxRuntime } from "./types/inbox/inboxRuntime.types";
import { startIsland } from "./helpers/island/startIsland";
import { registerIslandIpc } from "./ipc/registerIslandIpc";
import type { IslandRuntime } from "./types/island/island.types";
import type { ActiveWorkInput } from "./types/desktop-lifecycle/desktopLifecycle.types";
import { computerInboxesChangedChannel } from "@shared/inbox/computers";
import { inboxOpenChannel } from "@shared/inbox/gateway";
import type { InboxOpen } from "@shared/ipc/types/inboxGateway.types";
import type { InboxTarget } from "@shared/types/inbox/inbox.types";
import { personalizationChangedChannel } from "@shared/personalization/gateway";
import { isPersonalWorkspace } from "@shared/personalization/workspaces";
import type { NativeRuntime } from "./types/native-runtime/runtime.types";
import path from "node:path";
import { AppSettingsStore } from "./appSettingsStore";
import {
  initializeAutoUpdates,
  onAutoUpdateStatusChanged
} from "./autoUpdates";
import { resolveHardwareAccelerationEnabledAtStartup } from "./hardwareAcceleration";
import { parseLaunchCommand } from "./launchCommand";
import { getAppImportLedgerPath, getAppSettingsPath, getKeybindingsPath, getPersonalWorkspaceDir, getProjectsIndexPath, getRecentProjectsPath, getSessionsIndexPath, getToolConfigPath, getStateDir, getNoraRoot } from "./noraPaths";
import { applyLinuxDesktopIdentity, applyMacDockIcon as applyMacDockIconHelper, getAppIcon as getAppIconHelper, pathIsWithinAnyMount } from "./helpers/appRuntimeAssets";
import { getImportedImageTargetPath } from "./helpers/browserImageImport";
import { createLaunchCommandQueueController } from "./helpers/launchCommandQueue";
import { createMainWindowNotifications } from "./helpers/mainWindowNotifications";
import { createTerminalDataBatcher } from "./helpers/terminalDataBatcher";
import { attachMainWindowRecovery } from "./helpers/mainWindowRecovery";
import { createMainUserInteractionsController } from "./helpers/mainUserInteractions";
import { createGitHubCloneController } from "./helpers/githubRepoClone";
import { createProjectWorkspace } from "./helpers/projectWorkspaceCreation";
import { handleSquirrelLifecycle, loadEnvFile } from "./helpers/startupRuntime";
import { configureWebviewGuests, isAllowedBrowserGuestUrl } from "./helpers/webviewSecurity";
import { attachCloseSessionTabShortcutForwarding } from "./helpers/closeSessionTabShortcutForwarding";
import {
  attachWindowStateListeners as attachWindowStateListenersHelper,
  focusMainWindow as focusMainWindowHelper,
  getWindowState as getWindowStateHelper,
  shutdownMainWindow as shutdownMainWindowHelper,
  watchRendererDist as watchRendererDistHelper
} from "./helpers/windowLifecycle";
import {
  parseAllowedExternalUrl as parseAllowedExternalUrlHelper,
  validateImportBrowserImagePayload as validateImportBrowserImagePayloadHelper,
  validateMoveWorkspaceFilePayload as validateMoveWorkspaceFilePayloadHelper,
  validateWriteWorkspaceFilePayload as validateWriteWorkspaceFilePayloadHelper
} from "./helpers/ipcValidation";
import { buildStateDelta, compactStateForRenderer } from "./helpers/stateSnapshot";
import { createStateBroadcastController } from "./helpers/stateBroadcast";
import { registerDeploymentIpc } from "./ipc/registerDeploymentIpc";
import { registerForgeIpc } from "./ipc/registerForgeIpc";
import { registerRemoteIpc } from "./ipc/registerRemoteIpc";
import { Orchestrator } from "./orchestrator";
import { registerAgentUsageIpc } from "./ipc/registerAgentUsageIpc";
import { registerSessionIpc } from "./ipc/registerSessionIpc";
import { registerSystemIpc } from "./ipc/registerSystemIpc";
import { registerToolingIpc } from "./ipc/registerToolingIpc";
import { registerMacApplicationMenuIpc } from "./ipc/registerMacApplicationMenuIpc";
import { registerKeybindingsIpc } from "./ipc/registerKeybindingsIpc";
import { registerAppImportIpc } from "./ipc/registerAppImportIpc";
import { createAppImportRuntime } from "./helpers/appImportRuntime";
import { APP_IMPORT_CHANNELS } from "@shared/app-import/gateway";
import { createKeybindingsFileStore } from "./keybindings/keybindingsStore";
import { createKeybindingsService } from "./keybindings/keybindingsService";
import { keybindingPlatformFrom } from "@shared/keybindings/chord";
import { KEYBINDINGS_CHANNELS } from "@shared/keybindings/gateway";
import { registerLoopIpc } from "./ipc/registerLoopIpc";
import { registerWindowIpc } from "./ipc/registerWindowIpc";
import { registerWorkspaceIpc } from "./ipc/registerWorkspaceIpc";
import type { OrchestratorFacade } from "./types/orchestratorFacade.types";
import { unmountRemoteWorkspace } from "./remoteMounts";
import type { MainServices } from "./services/mainServices";
import { createLoopStore } from "./loops/loopStore";
import { createLoopRunner } from "./loops/loopRunner";
import { createLoopTriggerService } from "./loops/loopTriggers";
import { createLoopTriggerStateStore } from "./loops/loopTriggerState";
import { defaultSchedule } from "./scheduling/dueTimer";
import type { LoopTriggerService } from "./types/loopTriggers.types";
import { createLoopThreadRuntime } from "./loops/threadRuntime";
import type { LoopRunner } from "./types/loopRunner.types";
import { createWorktreeCheckoutSync } from "./helpers/worktreeCheckoutSync";
import { applyAppProfile } from "./helpers/appProfile";

// First statement: everything below reads Nora state paths or Electron userData.
applyAppProfile(app, { homeDirectory: os.homedir(), productName: APP_SHORT_NAME, developmentProfileName: process.env.NORA_DEV_PROFILE });

let mainWindow: BrowserWindow | null = null;
let mainWindowCornerMode: WindowCornerMode = "none";
let orchestrator: OrchestratorFacade;
let services: MainServices;
let softwareUpdates: SoftwareUpdates;
let nativeRuntime: NativeRuntime;
let loopRunner: LoopRunner;
let loopTriggers: LoopTriggerService | null = null;
let remoteAccess: RemoteAccessService | null = null;
let remoteRuntimes: RemoteRuntimesService | null = null;
let organizations: OrganizationService | null = null;
let orgUsage: OrgUsageRuntime | null = null;
let orgThreads: OrgThreadsCoordinator | null = null;
const orgApprovals = createOrgApprovalsCoordinator({
  organizations: () => organizations,
  onInboxChanged: () => { inbox?.service.refreshOrgApprovals(); }
});
const orgPolicy = createOrgPolicyEnforcer({
  organizations: () => organizations,
  approvals: orgApprovals
});
const browserCdpService = createBrowserCdpService({
  openVisibleTab: (request) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.webContents.send(computerUseOpenBrowserTabChannel, request);
    return true;
  },
  closeVisibleTab: (request) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.webContents.send(computerUseCloseBrowserTabChannel, request);
    return true;
  },
  onBrowserActivity: (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(computerUseBrowserActivityChannel, event);
    }
  },
  onBrowserPauseChanged: (prompts) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(computerUseBrowserPauseChangedChannel, prompts);
    }
  }
});
let stopRendererWatcher: (() => void) | null = null;
let isClosingMainWindow = false;
const windowStartup = createWindowStartup({
  hasWindow: () => !!mainWindow && !mainWindow.isDestroyed(),
  createWindow,
  showWindow: focusMainWindow
});
const desktopLifecycle = createDesktopLifecycle({
  platform: process.platform,
  readSettings: () => appSettings.lifecycle,
  getRemoteAccess: () => remoteAccess,
  getMainWindow: () => mainWindow,
  showMainWindow: () => windowStartup.activate(),
  quit: () => app.quit(),
  createTray: createElectronTrayFactory(path.join(__dirname, "..", "renderer"), process.platform),
  sleepBlocker: createSleepBlocker({ powerSaveBlocker }),
  loginItem: createLoginItemAdapter({ platform: process.platform, app,
    fs: { mkdir: async (directory) => { await mkdir(directory, { recursive: true }); },
      writeFile: async (file, content) => { await writeFile(file, content, { mode: 0o600 }); },
      removeFile: async (file) => { await rm(file, { force: true }); } },
    env: process.env, homeDirectory: os.homedir(), execPath: process.execPath, argv: process.argv,
    log: console.error }),
  log: console.error
});
const appShutdown = createAppShutdown({
  confirmQuit: createQuitConfirmation({
    countActiveWork: () => countActiveWork(readActiveWork()),
    showPrompt: (prompt) => showElectronQuitPrompt(prompt, mainWindow), log: console.error
  }),
  shutdown: async () => {
    // Flush analytics alongside the rest of shutdown; it gives up after a few seconds offline.
    const analyticsFlushed = analytics?.shutdown();
    island?.dispose();
    desktopLifecycle.dispose();
    terminalDataBatcher.dispose();
    remoteRuntimes?.shutdown();
    await remoteAccess?.shutdown();
    orgPolicy.dispose();
    orgApprovals.dispose();
    orgThreads?.dispose();
    await orgUsage?.dispose();
    organizations?.shutdown();
    await settingsSync.dispose();
    accountRuntime.dispose();
    loopTriggers?.dispose();
    loopRunner?.dispose();
    inbox?.stop();
    await nativeRuntime?.shutdown();
    if (mainWindow) await shutdownMainWindow();
    orchestrator.disposeAllRuntimeSessions();
    await analyticsFlushed;
  },
  quit: () => app.quit(),
  onFailure: (message) => console.error("Nora shutdown failed:", message)
});
const appSettingsStore = new AppSettingsStore(getAppSettingsPath(), electronSecretCodecs.standard);
let appSettings: AppSettings = DEFAULT_APP_SETTINGS;
let inbox: InboxRuntime | null = null;
let island: IslandRuntime | null = null;
let analytics: AnalyticsService | null = null;
const windowSettingsPort = createWindowSettingsPort({ send(request) {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error("Open Nora to change window preferences.");
  mainWindow.webContents.send(WINDOW_SETTINGS_CHANNELS.request, request);
} });
const windowGlass = createWindowGlassController({
  platform: process.platform,
  setThemeSource: (source) => { nativeTheme.themeSource = source; }
});
let lastWindowThemeMode: "system" | "light" | "dark" = "system";
let lastWindowResolvedTheme: "light" | "dark" = "dark";
// Keep the original ledger path so the shared budget includes earlier email reviews.
const homeTriage = createHomeTriage({ settings: () => appSettings.ai, file: path.join(getStateDir(), "mail-triage.json"), codec: electronSecretCodecs.standard });
const settingsUpdates = createSettingsUpdates({ read: () => appSettings,
  save: async (next) => {
    const previous = appSettings;
    appSettings = await appSettingsStore.save(next);
    void analytics?.settingsSaved(previous, appSettings).catch((error: unknown) => console.warn("[analytics] Settings change not recorded", error));
    return appSettings;
  },
  onSaved: () => {
    homeTriage.settingsChanged();
    settingsSync.localChanged();
    desktopLifecycle.settingsChanged();
    island?.settingsChanged();
    windowGlass.applyAppearance(mainWindow, {
      glassIntensity: appSettings.glassIntensity,
      themeMode: lastWindowThemeMode,
      resolvedTheme: lastWindowResolvedTheme,
      hardwareAccelerationEnabled: hardwareAccelerationEnabledAtStartup
    });
  }
});
const workspaceLoadingTimingByProject = new Map<string, { startedAt: number; lastStepAt: number }>();
const SQUIRREL_WINDOW_LIFETIME_MS = APP_RUNTIME_SETTINGS.main.squirrelWindowLifetimeMs;
const STATE_BROADCAST_INTERVAL_MS = APP_RUNTIME_SETTINGS.main.stateBroadcastIntervalMs;
const inviteLinkRequests = createInviteLinkRequests(() => windowStartup.activate());
const appInstallRequests = createAppInstallRequests((id) => {
  if (isDevelopmentMode) console.info(`[nora apps] Received install link: ${id}`);
  windowStartup.activate();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(appsInstallRequestedChannel, id);
});

const DEV_ANALYTICS_SWITCH = APP_RUNTIME_SETTINGS.main.devAnalyticsSwitch;
const isDevelopmentMode = process.env.NORA_DEV_WATCH === "1";
const devModeAnalyticsEnabled = app.commandLine.hasSwitch(DEV_ANALYTICS_SWITCH);
const MAX_IMPORTED_IMAGE_BYTES = APP_RUNTIME_SETTINGS.main.maxImportedImageBytes;
const EXTERNAL_URL_ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(APP_RUNTIME_SETTINGS.main.externalUrlAllowedProtocols);
const analyticsRuntimeConfig: Omit<AnalyticsRuntimeConfig, "usageStatisticsRequireConsent"> = {
  isDevelopmentMode,
  devModeAnalyticsSwitch: DEV_ANALYTICS_SWITCH,
  devModeAnalyticsEnabled,
  analyticsAllowedInCurrentRun: !isDevelopmentMode || devModeAnalyticsEnabled
};

function configureMediaPermissions(): void {
  const ses = session.defaultSession;
  if (!ses) {
    return;
  }

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media") {
      callback(true);
      return;
    }
    callback(false);
  });

  ses.setPermissionCheckHandler((_webContents, permission) => permission === "media");
}

const {
  notifyWindowStateChanged,
  notifyAppClosingProgress,
  notifyTerminalData,
  notifyLocalTerminalChanged,
  notifyRemoteMountOutput,
  notifyToolSkillInstallOutput,
  notifyWorkspaceTasksChanged,
  notifyWorkspaceLoadingProgress,
  notifyVercelRuntimeLogEvent,
  notifyAutoUpdateStatus,
  notifyForgeOAuthDevicePrompt
} = createMainWindowNotifications({
  getMainWindow: () => mainWindow,
  getWindowState,
  workspaceLoadingTimingByProject
});
const terminalDataBatcher = createTerminalDataBatcher({ flush: notifyTerminalData });

const {
  notifyStateChanged,
  scheduleStateChanged,
  setLastBroadcastSnapshot
} = createStateBroadcastController({
  getMainWindow: () => mainWindow,
  compactStateForRenderer,
  buildStateDelta,
  stateBroadcastIntervalMs: STATE_BROADCAST_INTERVAL_MS
});

const { enqueueParsedLaunchCommand, flushLaunchCommands } = createLaunchCommandQueueController({
  parseLaunchCommand,
  getAppPath: () => app.getAppPath(),
  withSnapshot,
  selectProject: (projectRoot) => services.workspace.selectProject(projectRoot),
  createWorkspaceTask: (projectId, content) => services.workspace.createWorkspaceTask(projectId, content),
  canHandle: () => Boolean(mainWindow && !mainWindow.isDestroyed() && orchestrator)
});

const {
  showAgentCompletionNotification,
  showProjectPicker,
  showProjectPickerAtPath,
  chooseMountedProject
} = createMainUserInteractionsController({
  getMainWindow: () => mainWindow,
  getAppSettings: () => appSettings,
  getAppIcon,
  getSnapshot: () => services.snapshot.getSnapshot(),
  withSnapshot,
  compactStateForRenderer,
  focusMainWindow,
  focusAgent: (agentId) => services.session.focusAgent(agentId),
  onFocusAgentSnapshot: (snapshot) => {
    scheduleStateChanged(snapshot, { preferDelta: false });
  },
  onFocusAgentError: (error) => {
    console.error("Failed to focus agent from notification.", error);
  },
  selectProject: (projectRoot) => services.workspace.selectProject(projectRoot),
  unmountRemoteWorkspace
});

function parseAllowedExternalUrl(value: string): URL {
  return parseAllowedExternalUrlHelper(value, EXTERNAL_URL_ALLOWED_PROTOCOLS);
}

function validateMoveWorkspaceFilePayload(payload: { projectId: string; fromPath: string; toPath: string }): void {
  validateMoveWorkspaceFilePayloadHelper(payload);
}

function validateWriteWorkspaceFilePayload(payload: WriteWorkspaceFilePayload): void {
  validateWriteWorkspaceFilePayloadHelper(payload);
}

function validateImportBrowserImagePayload(payload: ImportBrowserImagePayload): void {
  validateImportBrowserImagePayloadHelper(payload, EXTERNAL_URL_ALLOWED_PROTOCOLS);
}

async function importBrowserImageToWorkspace(payload: ImportBrowserImagePayload): Promise<AppState> {
  console.log("[nora main] importBrowserImageToWorkspace started", payload);
  validateImportBrowserImagePayload(payload);
  let contentType: string | null = payload.mimeType || null;
  let targetPath: string;
  let buffer: Buffer;

  if (payload.data) {
    buffer = Buffer.from(payload.data);
    targetPath = getImportedImageTargetPath(payload, contentType);
    console.log("[nora main] importBrowserImageToWorkspace received binary data", {
      mimeType: contentType,
      byteLength: buffer.byteLength,
      targetPath
    });
  } else {
    if (!payload.sourceUrl) {
      throw new Error("Dropped image did not include file data or a source URL.");
    }

    const browserSession = session.fromPartition("persist:nora-browser");
    const sourceUrl = parseAllowedExternalUrl(payload.sourceUrl).toString();
    const response = await browserSession.fetch(sourceUrl);
    console.log("[nora main] importBrowserImageToWorkspace fetched", {
      sourceUrl: payload.sourceUrl,
      resolvedUrl: response.url,
      status: response.status,
      ok: response.ok,
      contentType: response.headers.get("content-type")
    });
    if (!response.ok) {
      throw new Error(`Image download failed with status ${response.status}.`);
    }

    contentType = response.headers.get("content-type");
    if (contentType && !contentType.toLowerCase().startsWith("image/")) {
      throw new Error(`Dropped content is not an image (${contentType}).`);
    }

    targetPath = getImportedImageTargetPath(payload, contentType, response.url || payload.sourceUrl);
    buffer = Buffer.from(await response.arrayBuffer());
  }
  if (buffer.byteLength > MAX_IMPORTED_IMAGE_BYTES) {
    throw new Error(`Dropped image exceeds ${Math.round(MAX_IMPORTED_IMAGE_BYTES / (1024 * 1024))}MB size limit.`);
  }
  console.log("[nora main] importBrowserImageToWorkspace saving", {
    projectId: payload.projectId,
    rootPath: payload.rootPath,
    directoryPath: payload.directoryPath,
    targetPath,
    byteLength: buffer.byteLength
  });

  return services.workspace.importWorkspaceBinaryFile({
    projectId: payload.projectId,
    path: targetPath,
    rootPath: payload.rootPath,
    content: buffer
  });
}

loadEnvFile(process.cwd());

const shouldExitForSquirrelLifecycle = handleSquirrelLifecycle(SQUIRREL_WINDOW_LIFETIME_MS);
const hasSingleInstanceLock = shouldExitForSquirrelLifecycle ? false : app.requestSingleInstanceLock();
const accountScheme = resolveAccountScheme(app.isPackaged);
const mcpAppFrames = createMcpAppFrames(accountScheme);
const accountRuntime = createAccountRuntime({
  scheme: accountScheme,
  configPath: runtimeConfigPath("account-config.json"),
  rendererDirectory: path.join(__dirname, "..", "renderer"),
  mainWindow: () => mainWindow,
  onSessionChanged: () => { settingsSync.sessionChanged(); remoteAccess?.sessionChanged(); remoteRuntimes?.sessionChanged(); organizations?.sessionChanged(); },
  hostedFrames: (url) => mcpAppFrames.respond(url)
});
/** User keybinding overrides; also the main-process entry point (`applyKeybindingOverrides`) for importers. */
const keybindings = createKeybindingsService({
  platform: keybindingPlatformFrom(process.platform),
  store: createKeybindingsFileStore({ path: getKeybindingsPath(), nextId: () => randomUUID(),
    onReadError: (error) => console.warn("[keybindings] Could not read keybindings.json; using defaults.", error) })
});
const settingsSync = createSettingsSyncService({ path: path.join(getStateDir(), "settings-sync.json"),
  client: accountRuntime.cloud, session: accountRuntime.session, readSettings: () => appSettings,
  updateSettings: settingsUpdates.update, providers: () => nativeRuntime.personalization.state().providers,
  onSettingsApplied: () => nativeRuntime.personalization.publish(),
  notify: (state) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(SYNC_CHANNELS.changed, state); },
  applied: (input) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(SYNC_CHANNELS.applied, input); }
});

if (!shouldExitForSquirrelLifecycle && !hasSingleInstanceLock) {
  app.quit();
}

const hardwareAccelerationEnabledAtStartup = shouldExitForSquirrelLifecycle
  ? true
  : resolveHardwareAccelerationEnabledAtStartup(getAppSettingsPath(), process.env);

if (!shouldExitForSquirrelLifecycle && !hardwareAccelerationEnabledAtStartup) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch("disable-gpu");
}

if (!shouldExitForSquirrelLifecycle) {
  app.setName(APP_SHORT_NAME);
  applyLinuxDesktopIdentity();
}

if (!shouldExitForSquirrelLifecycle) {
  initializeAutoUpdates();
}

function getAppIcon() {
  return getAppIconHelper(__dirname);
}

function applyMacDockIcon(): void {
  applyMacDockIconHelper(getAppIcon);
}

function getWindowState(): WindowState {
  return getWindowStateHelper(mainWindow, mainWindowCornerMode);
}

function createWindow(): void {
  const startHidden = desktopLifecycle.takeStartHidden();
  const initialGlassOptions = getInitialWindowGlassOptions({
    glassIntensity: appSettings.glassIntensity,
    hardwareAccelerationEnabled: hardwareAccelerationEnabledAtStartup,
    platform: process.platform
  });
  const frameConfig = resolveMainWindowFrameConfig({
    platform: process.platform,
    osRelease: os.release(),
    hardwareAccelerationEnabled: hardwareAccelerationEnabledAtStartup,
    glassIntensity: appSettings.glassIntensity,
    env: process.env
  });
  mainWindowCornerMode = frameConfig.cornerMode;
  const surfaceOptions = {
    ...initialGlassOptions,
    ...frameConfig.browserWindowOptions
  };
  mainWindow = new BrowserWindow({
    show: !startHidden,
    width: 1480,
    height: 980,
    minWidth: 1180,
    minHeight: 760,
    ...surfaceOptions,
    title: APP_SHORT_NAME,
    // macOS ignores the window icon (the bundle supplies it), so only other platforms pay to decode it.
    ...(process.platform === "darwin" ? {} : { icon: getAppIcon() }),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });
  windowGlass.registerWindow(mainWindow, {
    initiallyTransparent: Boolean(
      surfaceOptions.vibrancy || surfaceOptions.backgroundMaterial || surfaceOptions.transparent
    ),
    preserveTransparentBacking: frameConfig.preserveTransparentBacking
  });

  mainWindow.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    if (!isAllowedBrowserGuestUrl(params.src)) {
      event.preventDefault();
      return;
    }

    delete webPreferences.preload;

    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
  });

  if (process.platform === "linux") {
    mainWindow.setIcon(getAppIcon());
  }

  mainWindow.setMenuBarVisibility(false);
  attachWindowStateListeners(mainWindow);
  attachCloseSessionTabShortcutForwarding(mainWindow, () =>
    keybindings.resolved().find((binding) => binding.commandId === "close-active-session-tab")?.chord ?? null);
  attachMainWindowRecovery({
    window: mainWindow,
    isClosing: () => isClosingMainWindow,
    quit: () => app.quit()
  });
  if (!startHidden) mainWindow.maximize();

  void accountRuntime.load(mainWindow).catch((error: unknown) => {
    console.error("Nora's renderer could not load:", error);
    dialog.showErrorBox("Nora could not open", "Your local settings could not be restored. Restart Nora to try again.");
  });

  if (process.env.NORA_DEV_WATCH === "1") {
    stopRendererWatcher?.();
    stopRendererWatcher = watchRendererDist();
  }

  mainWindow.on("close", (event) => {
    if (isClosingMainWindow) {
      return;
    }

    event.preventDefault();
    if (appShutdown.isQuitting() || !desktopLifecycle.retainWindowOnClose()) void shutdownMainWindow();
  });

  mainWindow.on("closed", () => {
    stopRendererWatcher?.();
    stopRendererWatcher = null;
    isClosingMainWindow = false;
    mainWindow = null;
    if (desktopLifecycle.shouldQuitWhenWindowsClosed()) app.quit();
  });
}

function focusMainWindow(): void {
  focusMainWindowHelper(mainWindow);
}

/** Brings Nora forward and shows an inbox target: a thread, or the inbox itself. */
function showInboxTarget(target: InboxTarget): void {
  windowStartup.activate();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(inboxOpenChannel, { runtimeId: null, target } satisfies InboxOpen);
}

/** Threads and terminal agents as they stand now; empty until the runtime and services have started. */
function readActiveWork(): ActiveWorkInput {
  return { conversations: nativeRuntime?.host.summaries() ?? [], agents: services?.snapshot.getSnapshot().agents ?? [] };
}

async function shutdownMainWindow(): Promise<void> {
  await shutdownMainWindowHelper({
    getMainWindow: () => mainWindow,
    getIsClosing: () => isClosingMainWindow,
    setIsClosing: (nextValue) => {
      isClosingMainWindow = nextValue;
    },
    notifyAppClosingProgress,
    stopAllAgentsGracefully: (onProgress) => services.session.stopAllAgentsGracefully(onProgress)
  });
}

function attachWindowStateListeners(window: BrowserWindow): void {
  attachWindowStateListenersHelper(window, () => notifyWindowStateChanged());
}

function watchRendererDist(): () => void {
  return watchRendererDistHelper({
    rendererDir: path.join(__dirname, "..", "renderer"),
    getMainWindow: () => mainWindow
  });
}

async function withSnapshot(action: () => Promise<AppState>): Promise<AppState> {
  const snapshot = await action();
  scheduleStateChanged(snapshot, { preferDelta: false });
  return compactStateForRenderer(snapshot);
}

function registerIpc(): void {
  const isAllowedSender = (event: import("./types/execution/gateway.types").ConversationInvocation): boolean =>
    !!mainWindow && !mainWindow.isDestroyed() && event.sender.id === mainWindow.webContents.id
      && event.senderFrame === mainWindow.webContents.mainFrame && event.senderFrame.url === mainWindow.webContents.getURL();
  if (remoteAccess) registerRemoteAccessIpc({ ipc: ipcMain, service: remoteAccess, isAllowedSender });
  registerSoftwareIpc({ ipc: ipcMain, local: softwareUpdates, remote: (runtimeId) => remoteRuntimes?.endpoint(runtimeId) ?? null, isAllowedSender });
  if (remoteRuntimes) registerRemoteRuntimesIpc({ ipc: ipcMain, service: remoteRuntimes, isAllowedSender });
  if (organizations) registerOrganizationIpc({ ipc: ipcMain, service: organizations, threads: orgThreads ?? undefined, isAllowedSender });
  registerAccountIpc({ ipc: ipcMain, runtime: accountRuntime, isAllowedSender });
  registerWindowSettingsIpc({ ipc: ipcMain, port: windowSettingsPort, isAllowedSender });
  registerSettingsSyncIpc({ ipc: ipcMain, service: settingsSync, isAllowedSender });
  const localEndpoint = createLocalEndpoint(nativeRuntime.host);
  registerConversationIpc({ ipc: ipcMain, isAllowedSender, mcpAppFrames, openOutputFile: openOutputFileWithSystem, 
    resolveEndpoint: (environmentId) => environmentId === localEndpoint.environmentId ? localEndpoint : remoteRuntimes?.endpoint(environmentId) ?? null });
  registerHtmlPreviewIpc({ ipc: ipcMain, isAllowedSender, frames: mcpAppFrames });
  registerSlashCommandsIpc({ ipc: ipcMain, isAllowedSender, list: (request) => nativeRuntime.listSlashCommands(request) });
  registerBotHomeIpc({
    ipc: ipcMain,
    isAllowedSender,
    botHome: nativeRuntime.botHome,
    findBot: (workspaceId, botId) => {
      const state = nativeRuntime.personalization.state();
      const entry = effectiveBots(state.personalization.bots, workspaceId, state.sharedBots).find((candidate) => candidate.bot.id === botId);
      if (!entry) return null;
      const sharedWorkspacePath = entry.bot.scope.kind === "workspace" && entry.bot.scope.storage === "shared"
        ? (() => {
          const targetId = entry.bot.scope.workspaceId;
          return state.workspaces.find((workspace) => workspace.id === targetId)?.workspace.path ?? null;
        })()
        : null;
      return { bot: entry.bot, sharedWorkspacePath };
    },
    syncSoulToBot: async (bot, instructions) => {
      await nativeRuntime.personalization.request({ kind: "save-bot", bot: { ...bot, instructions }, previousScope: bot.scope });
    },
    openFolder: async (selectedPath) => { const error = await shell.openPath(selectedPath); if (error) throw new Error(error); }
  });
  registerBotMemoryIpc({ ipc: ipcMain, isAllowedSender, memory: nativeRuntime.memory, reviews: nativeRuntime.memoryReviewLog, now: () => new Date() });
  registerBotRoutineIpc({ ipc: ipcMain, isAllowedSender, routines: nativeRuntime.routines });
  const focusWorkspaces = () => nativeRuntime.personalization.state().workspaces.map(({ id, name, kind, workspace }) => ({ id, name, kind, path: workspace.path }));
  registerHomeFocusIpc({
    ipc: ipcMain,
    isAllowedSender,
    triage: homeTriage,
    connectors: nativeRuntime.connectors.tools,
    workspaces: focusWorkspaces,
    extraSources: createExtraSignalCollector({
      workspaces: focusWorkspaces,
      connectors: nativeRuntime.connectors.tools,
      forge: { getForgeTriage: (projectId, credentials) => services.forge.getForgeTriage(projectId, credentials) },
      obsidian: nativeRuntime.obsidian
    })
  });
  registerCalendarIpc({ ipc: ipcMain, isAllowedSender, calendar: createCalendarService({ connectors: nativeRuntime.connectors.tools, providers: [googleCalendarProvider] }) });
  if (inbox && remoteRuntimes) registerInboxIpc({ ipc: ipcMain, isAllowedSender, inbox: inbox.service, computers: remoteRuntimes });
  if (island) registerIslandIpc({ ipc: ipcMain, runtime: island, isAllowedSender });
  registerConnectorIpc({ ipc: ipcMain, isAllowedSender, connectors: nativeRuntime.connectors });
  registerConnectorAuthPromptIpc({ ipc: ipcMain, isAllowedSender, prompts: nativeRuntime.connectorAuthPrompts, connectors: nativeRuntime.connectors });
  registerComputerUseIpc({ ipc: ipcMain, isAllowedSender, service: nativeRuntime.computerUse, browser: browserCdpService });
  registerObsidianIpc({
    ipc: ipcMain,
    isAllowedSender,
    service: nativeRuntime.obsidian,
    pickFolder: async () => {
      const selection = await dialog.showOpenDialog({
        properties: ["openDirectory"],
        title: "Select Obsidian vault folder"
      });
      return selection.canceled ? null : (selection.filePaths[0] ?? null);
    },
    openExternal: (url) => shell.openExternal(url)
  });
  registerAppsIpc({ ipc: ipcMain, isAllowedSender, apps: nativeRuntime.apps, connectors: nativeRuntime.connectors, installRequests: appInstallRequests, files: createAppFileDialogs(() => mainWindow), now: () => new Date().toISOString() });
  registerTaskImportIpc({ ipc: ipcMain, isAllowedSender, service: nativeRuntime.taskImportSources });
  registerSecretIpc({ ipc: ipcMain, isAllowedSender, secrets: nativeRuntime.secrets });
  registerChatBranchIpc({ ipc: ipcMain, isAllowedSender, start: (request) => nativeRuntime.startBranch(request),
    name: (message) => nativeRuntime.nameBranch(message) });
  registerDirectContextIpc({ ipc: ipcMain, isAllowedSender, preview: (request) => nativeRuntime.previewDirectContext(request) });
  registerPersonalizationIpc({ ipc: ipcMain, isAllowedSender, service: nativeRuntime.personalization,
    notify: (state) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(personalizationChangedChannel, state); } });
  onAutoUpdateStatusChanged((status) => {
    notifyAutoUpdateStatus(status);
  });

  const githubClone = createGitHubCloneController({
    getMainWindow: () => mainWindow,
    withSnapshot,
    selectProject: (projectRoot) => services.workspace.selectProject(projectRoot),
    notifyCloneProgress: (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("workspace:clone-progress", payload);
      }
    }
  });

  registerWorkspaceIpc({
    services,
    withSnapshot,
    compactStateForRenderer,
    getAppSettings: () => appSettings,
    importBrowserImageToWorkspace,
    validateMoveWorkspaceFilePayload,
    validateWriteWorkspaceFilePayload,
    createProjectWorkspace: (payload) =>
      createProjectWorkspace(payload, {
        getMainWindow: () => mainWindow,
        getSnapshot: () => services.snapshot.getSnapshot(),
        compactStateForRenderer,
        withSnapshot,
        selectProject: (projectRoot) => services.workspace.selectProject(projectRoot)
      }),
    getDefaultCloneParentDirectory: githubClone.getDefaultCloneParentDirectory,
    chooseCloneParentDirectory: githubClone.chooseCloneParentDirectory,
    listGitHubRepositories: githubClone.listGitHubRepositories,
    cloneGitHubWorkspace: githubClone.cloneGitHubWorkspace,
    cancelCloneGitHubWorkspace: githubClone.cancelActiveClone
  });

  registerForgeIpc({
    services,
    notifyForgeOAuthDevicePrompt
  });
  registerDeploymentIpc({
    services,
    notifyVercelRuntimeLogEvent
  });

  registerSessionIpc({ services, withSnapshot });

  registerLoopIpc({ loopRunner, loopTriggers: () => loopTriggers });

  registerAgentUsageIpc();

  registerSystemIpc({
    parseAllowedExternalUrl,
    showProjectPicker,
    showProjectPickerAtPath,
    getWindowState,
    openLocalTerminal: () => services.session.openLocalTerminal(),
    sendTerminalInput: (sessionId, input) => services.session.sendTerminalInput(sessionId, input),
    getAppSettings: () => appSettings,
    requestQuit: appShutdown.request,
    saveAppSettings: (nextSettings, baseline) => settingsUpdates.update((current) => withMainOwnedSettings(current, nextSettings, baseline)),
    showAgentCompletionNotification,
    getSnapshot: () => services.snapshot.getSnapshot(),
    getLocalTerminalState: () => services.snapshot.getLocalTerminalState()
  });

  registerMacApplicationMenuIpc({ getMainWindow: () => mainWindow, keybindings });
  if (analytics) registerAnalyticsIpc({ ipc: ipcMain, isAllowedSender, record: analytics.recordFromRenderer,
    runtimeConfig: { ...analyticsRuntimeConfig, ...analytics.runtimeConfig } });
  registerKeybindingsIpc({ ipc: ipcMain, service: keybindings, isAllowedSender,
    notify: (file) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(KEYBINDINGS_CHANNELS.changed, file); } });
  registerAppImportIpc({ ipc: ipcMain, isAllowedSender, service: createAppImportRuntime({
    ledgerPath: getAppImportLedgerPath(), nextId: () => randomUUID(), now: () => new Date().toISOString(),
    services, settings: { read: () => appSettings, update: settingsUpdates.update }, native: () => nativeRuntime, keybindings,
    onProgress: (progress) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(APP_IMPORT_CHANNELS.progress, progress); } }) });

  registerRemoteIpc({
    services,
    withSnapshot,
    chooseMountedProject,
    notifyRemoteMountOutput,
    pathIsWithinAnyMount
  });

  registerToolingIpc({
    services,
    withSnapshot,
    notifyToolSkillInstallOutput
  });
  registerWindowIpc({
    getMainWindow: () => mainWindow,
    getWindowState,
    applyWindowAppearance: (payload) => {
      lastWindowThemeMode = payload.themeMode;
      lastWindowResolvedTheme = payload.resolvedTheme;
      return windowGlass.applyAppearance(mainWindow, {
        ...payload,
        hardwareAccelerationEnabled: hardwareAccelerationEnabledAtStartup
      });
    }
  });
}

async function bootstrap(): Promise<void> {
  appSettings = await appSettingsStore.load();
  const desktopAnalytics = createDesktopAnalytics({ configPath: runtimeConfigPath("analytics-config.json"), isDevelopmentMode,
    runtimeAllowed: analyticsRuntimeConfig.analyticsAllowedInCurrentRun, readSettings: () => appSettings });
  analytics = desktopAnalytics;
  // Before any IPC module registers, so every channel is counted.
  desktopAnalytics.instrumentIpc(ipcMain);
  setMainProcessErrorReporter(desktopAnalytics.recordError);
  void desktopAnalytics.start().catch(() => console.warn("[analytics] Could not send app launch count."));
  await keybindings.load();
  configureMediaPermissions();
  applyMacDockIcon();
  if (process.platform === "win32") {
    app.setAppUserModelId("com.nora.desktop");
  }

  orchestrator = new Orchestrator({
    recentProjectsPath: getRecentProjectsPath(),
    toolConfigPath: getToolConfigPath(),
    projectsIndexPath: getProjectsIndexPath(),
    sessionsIndexPath: getSessionsIndexPath(),
    onWorkspaceLoadingProgress: notifyWorkspaceLoadingProgress,
    onLocalTerminalChanged: notifyLocalTerminalChanged,
    isPersonalWorkspace: (projectRoot, projectId) =>
      nativeRuntime
        ? isPersonalWorkspace(nativeRuntime.personalization.state().workspaces, { id: projectId, rootPath: projectRoot })
        : false
  });
  services = orchestrator.createServices();
  softwareUpdates = openLocalSoftwareUpdates({ onUpdated: () => services.tooling.refreshCatalog({ force: true, awaitDetection: true }),
    runtime: () => nativeRuntime?.personalization ?? null });
  softwareUpdates.attachApp(desktopAppUpdates);
  const loopStore = createLoopStore({
    resolveStatePath: (projectId, relativePath) => {
      const project = projectWorkspace(services.snapshot.getSnapshot(), projectId)?.project;
      if (project?.location?.kind === "ssh") {
        throw new Error("Workflows currently require a local or mounted workspace.");
      }
      return services.workspace.resolveWorkspaceStatePath({ projectId, path: relativePath });
    }
  });
  const personalApprovals = createPersonalApprovals();
  loopRunner = createLoopRunner({
    personalApprovals,
    store: loopStore,
    connectors: () => nativeRuntime.connectors.tools,
    resolveBot: (projectId, botId) => {
      const boot = nativeRuntime.personalization.state();
      const workspaceId = boot.workspaces.find((entry) => entry.id === projectId)?.id;
      return workspaceId ? findEffectiveBot(boot.personalization.bots, workspaceId, boot.sharedBots, botId) : null;
    },
    nowIso: () => new Date().toISOString(),
    randomId: () => randomUUID(),
    prepareWorktree: (input) => orchestrator.prepareLoopRunWorktree(input),
    runtime: createLoopThreadRuntime({ host: () => nativeRuntime.host, boot: () => nativeRuntime.personalization.state(),
      registerCheckouts: (projectId, paths) => nativeRuntime.catalog.setProjectCheckouts(projectId, paths), nextId: randomUUID }),
    orgApprovals,
    notifyRunChanged: (run) => {
      inbox?.service.observeWorkflowRun(run);
      loopTriggers?.observeRun(run);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("loop-run:changed", run);
      }
    },
    notifyRunDeleted: (_projectId, runId) => { inbox?.service.forgetWorkflowRun(runId); },
    notifyRunOutput: (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("loop-run:output", payload);
      }
    },
    notifyDefinitionChanged: (definition) => {
      void loopTriggers?.refresh();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("loop-definition:changed", definition);
      }
    },
    resolveWorkspaceStatePath: (projectId, relativePath) =>
      services.workspace.resolveWorkspaceStatePath({ projectId, path: relativePath })
  });
  const runPlacement = (projectId: string) => workflowRunPlacement(services.snapshot.getSnapshot(), projectId);
  // Threads can run in any of a project's worktrees; the native catalog learns them once the runtime is up.
  const syncWorktreeCheckouts = createWorktreeCheckoutSync({
    sync: (projectId) => nativeRuntime.personalization.syncCheckouts(projectId),
    onError: (error) => console.error("Could not register worktree checkouts for threads", error)
  });
  orchestrator.onStateChanged((snapshot) => {
    scheduleStateChanged(snapshot);
    if (nativeRuntime) syncWorktreeCheckouts(snapshot);
  });
  orchestrator.onAgentTerminalData((sessionId, data) => {
    terminalDataBatcher.push(sessionId, data);
  });
  const initialSnapshot = await orchestrator.initialize();
  nativeRuntime = await openNativeRuntime({ secretCodecs: electronSecretCodecs,
    computerUseDriver: createCuaComputerUseDriver({ getConfiguredPath: () => appSettings.computerUse.driverPath, readSystemPermissions }),
    noraRoot: getNoraRoot(), stateDirectory: getStateDir(), personalDirectory: getPersonalWorkspaceDir(),
    attachments: createTurnAttachmentReader(app.getPath("userData")),
    readSettings: () => appSettings, updateSettings: settingsUpdates.update,
    windowSettings: windowSettingsPort, settingsSync,
    // Connected only after the runtime opens, so tools look it up when they are called.
    devices: { name: os.hostname(), view: () => remoteRuntimes?.view() ?? { status: "idle", message: null, runtimes: [], serverStep: null, plan: null },
      endpoint: (runtimeId) => remoteRuntimes?.endpoint(runtimeId) ?? null },
    onSettingsChanged: (settings) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("app:settings-changed", settings); },
    ...createWorkspaceRuntimePorts({ services, personalization: () => nativeRuntime.personalization }),
    chooseFolder: async () => { const selection = await dialog.showOpenDialog({ properties: ["openDirectory"], title: "Add workspace" });
      const selectedPath = selection.canceled ? null : selection.filePaths[0]; return selectedPath ? { path: selectedPath, name: path.basename(selectedPath) } : null; },
    openFolder: async (selectedPath) => { const error = await shell.openPath(selectedPath); if (error) throw new Error(error); },
    onTasksChanged: notifyWorkspaceTasksChanged,
    onRoutinesChanged: (botId) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(botRoutinesChangedChannel, { botId }); },
    onBotHomeChanged: (botId) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(botHomeChangedChannel, { botId }); },
    openExternal: (url) => shell.openExternal(url),
    connectorPolicy: orgPolicy,
    onConnectorsChanged: (connectors) => { inbox?.service.refreshConnectors(); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(connectorsChangedChannel, connectors); },
    onConnectorAuthPromptsChanged: (prompts) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(connectorAuthPromptsChangedChannel, prompts); },
    onComputerUsePromptsChanged: (prompts) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(computerUsePromptsChangedChannel, prompts); },
    onComputerUseStatusChanged: (status) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(computerUseStatusChangedChannel, status); },
    browser: browserCdpService,
    onSecretPromptsChanged: (prompts) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(secretPromptsChangedChannel, prompts); },
    onSecretVaultChanged: (secrets) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(secretVaultChangedChannel, secrets); },
    onAppsChanged: (apps) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(appsChangedChannel, apps); },
    onAppData: (data) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(appsDataChannel, data); },
    onAppBuildStep: (step) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(appsBuildingChannel, step); },
    onAppAlertsChanged: () => { inbox?.service.refreshAlerts(); },
    onTaskImportSourcesChanged: (sources) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(taskImportSourcesChangedChannel, sources); },
    workflows: {
      runner: loopRunner,
      runPlacement
    }
  });
  analytics?.observeRuns(nativeRuntime.host);
  loopTriggers = createLoopTriggerService({
    store: createLoopTriggerStateStore(getStateDir(), (error) => console.error("Could not read workflow trigger state", error)),
    projects: () => nativeRuntime.personalization.state().workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name })),
    listDefinitions: (projectId) => loopRunner.listDefinitions(projectId),
    listRuns: (projectId) => loopRunner.listRuns(projectId),
    launch: { runner: loopRunner, runPlacement },
    connectors: nativeRuntime.connectors.tools,
    clock: Date.now,
    schedule: defaultSchedule,
    onError: (error) => console.error("Workflow trigger failed", error),
    onStatusChanged: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("loop-trigger:changed", status);
    }
  });
  void loopTriggers.start().catch((error) => console.error("Could not start workflow triggers", error));
  orgUsage = startOrgUsage({ host: nativeRuntime.host, organizations: () => organizations, stateDirectory: getStateDir() });
  analytics?.reportInventory(() => {
    const threads = nativeRuntime.host.summaries();
    return { boot: nativeRuntime.personalization.state(), settings: appSettings, connectors: nativeRuntime.connectors.list(),
      apps: nativeRuntime.apps.list().length,
      threads: { total: threads.length, archived: threads.filter((summary) => summary.conversation.archivedAt !== null).length } };
  });
  inbox = startInboxRuntime({ host: nativeRuntime.host, stateDirectory: getStateDir(), getMainWindow: () => mainWindow, getAppIcon, focusMainWindow,
    notificationsEnabled: () => appSettings.agentCompletionNotificationsEnabled,
    computerNotificationsEnabled: () => appSettings.otherComputerNotificationsEnabled,
    respondWorkflow: personalApprovals.respond,
    projectIds: () => nativeRuntime.personalization.state().workspaces.map((entry) => entry.id),
    listWorkflowRuns: (projectId) => loopRunner.listRuns(projectId),
    workspaceForProject: (projectId) => nativeRuntime.personalization.state().workspaces.find((entry) => entry.id === projectId)?.id ?? null,
    connectors: () => nativeRuntime.connectors.list(), alerts: () => nativeRuntime.apps.activeAlerts(),
    orgApprovals: () => orgApprovals.inboxApprovals(),
    orgThreads: () => orgThreads?.inboxThreads() ?? [] });
  island = startIsland({ settings: () => appSettings.notchIsland, host: nativeRuntime.host, readWork: readActiveWork,
    onAgentsChanged: (listener) => orchestrator.onStateChanged(listener),
    paths: { preload: path.join(__dirname, "islandPreload.js"), html: path.join(__dirname, "..", "renderer", "island.html") },
    openThread: (conversationId) => showInboxTarget({ kind: "thread", conversationId }),
    openInbox: () => showInboxTarget({ kind: "inbox" }),
    openTerminalAgent: (agentId) => {
      windowStartup.activate();
      void services.session.focusAgent(agentId).then((snapshot) => scheduleStateChanged(snapshot, { preferDelta: false }))
        .catch((error: unknown) => console.error("The notch island could not open the terminal agent", error));
    },
    openNora: () => windowStartup.activate() });
  remoteAccess = createDesktopRemoteAccess({ directory: getStateDir(), attachmentDirectory: app.getPath("userData"), runtimeVersion: app.getVersion(), name: os.hostname(),
    management: nativeRuntime.personalization, addFolder: (folder) => nativeRuntime.personalization.addFolder(folder), account: accountRuntime, host: nativeRuntime.host, inbox: inbox.service, boot: () => nativeRuntime.personalization.state(),
    providerUsage: (kind) => services.tooling.getToolUsage(kind), software: softwareUpdates, routines: nativeRuntime.routines,
    connectors: { connectors: nativeRuntime.connectors, prompts: nativeRuntime.connectorAuthPrompts },
    respondOrgApproval: async (req) => {
      if (!organizations) throw new Error("Organisations are not available.");
      const outcome = await organizations.run(req.server, { kind: "respond-approval", orgId: req.orgId, approvalId: req.approvalId, input: req.input });
      if (!outcome.ok) throw new Error(outcome.message);
      if (!("approval" in outcome.value)) throw new Error("Unexpected approval response.");
      orgApprovals.refresh();
      return outcome.value.approval;
    },
    readOrgThread: async (query) => {
      if (!organizations) throw new Error("Organisations are not available.");
      const outcome = await organizations.run(query.server, {
        kind: "get-thread",
        orgId: query.orgId,
        threadId: query.threadId
      });
      if (!outcome.ok) throw new Error(outcome.message);
      if (!("thread" in outcome.value) || !("messages" in outcome.value)) throw new Error("Unexpected shared thread response.");
      if (outcome.value.thread.unreadCount > 0) {
        void organizations.run(query.server, {
          kind: "mark-thread-read",
          orgId: query.orgId,
          threadId: query.threadId,
          input: { lastReadSeq: outcome.value.thread.latestSeq }
        }).then(() => orgThreads?.refresh()).catch(() => undefined);
      }
      return outcome.value;
    },
    replyOrgThread: async (req) => {
      if (!organizations) throw new Error("Organisations are not available.");
      const outcome = await organizations.run(req.server, {
        kind: "post-thread-messages",
        orgId: req.orgId,
        threadId: req.threadId,
        input: {
          messages: [{
            clientMsgId: `mobile:${crypto.randomUUID()}`,
            authorKind: "user",
            body: req.body,
            mentions: []
          }]
        }
      });
      if (!outcome.ok) throw new Error(outcome.message);
      if (!("thread" in outcome.value) || !("messages" in outcome.value)) throw new Error("Unexpected shared thread response.");
      orgThreads?.refresh();
      return outcome.value;
    },
    phonePushEnabled: () => appSettings.phonePushNotificationsEnabled,
    onChanged: (view) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(remoteAccessChangedChannel, view); }
  });
  desktopLifecycle.attachRemoteAccess(remoteAccess);
  await remoteAccess.start();
  const sendToWindow = (channel: string, payload: unknown): void => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload); };
  remoteRuntimes = createDesktopRemoteRuntimes({ account: accountRuntime, name: os.hostname(), directory: getStateDir(), ownIds: () => remoteAccess?.installationIds() ?? [],
    registeredName: { read: () => remoteAccess?.view().runtime?.name ?? null, adopt: (name) => { void remoteAccess?.adoptName(name).catch((error: unknown) => console.error("[remote-access] new name not saved", error)); } },
    role: () => appSettings.personalization.defaultRole,
    onChanged: (view) => sendToWindow(remoteRuntimesChangedChannel, view),
    onTerminal: (update) => sendToWindow(remoteTerminalEventChannel, update) });
  const computerInboxes = createComputerInboxFeed(remoteRuntimes);
  computerInboxes.subscribe(() => sendToWindow(computerInboxesChangedChannel, remoteRuntimes?.inboxes() ?? []));
  inbox.attachComputers(computerInboxes);
  remoteRuntimes.start();
  orgThreads = createOrgThreadsCoordinator({
    organizations: () => organizations,
    linksStore: createSharedThreadLinksStore(getStateDir(), (error) => console.warn("Shared thread links could not be read:", error)),
    host: nativeRuntime.host,
    ownerName: () => {
      const state = accountRuntime.state();
      return state.status === "signed-in" ? state.user.name : "Owner";
    },
    onInboxChanged: () => { inbox?.service.refreshOrgThreads(); }
  });
  organizations = createDesktopOrganizations({ directory: getStateDir(), account: accountRuntime,
    onChanged: (view) => { orgApprovals.onOrganizationsChanged(view); orgThreads?.onOrganizationsChanged(view); orgPolicy.onOrganizationsChanged(view); orgUsage?.onOrganizationsChanged(view); sendToWindow(organizationChangedChannel, view); },
    onEvent: (event) => { orgApprovals.onOrganizationEvent(event); orgThreads?.onOrganizationEvent(event); orgPolicy.onOrganizationEvent(event); sendToWindow(organizationEventChannel, event); } });
  inviteLinkRequests.attach(organizations);
  void organizations.start().catch((error: unknown) => console.warn("Organisations could not start:", error instanceof Error ? error.message : "unknown error"));
  syncWorktreeCheckouts(services.snapshot.getSnapshot());
  registerIpc();
  await settingsSync.initialize();
  accountRuntime.initialize();
  desktopLifecycle.start();
  windowStartup.start();
  notifyStateChanged(initialSnapshot);
  setLastBroadcastSnapshot(initialSnapshot);
  notifyWindowStateChanged();
  void flushLaunchCommands();
  enqueueParsedLaunchCommand(process.argv, process.cwd());
}

if (!shouldExitForSquirrelLifecycle && hasSingleInstanceLock) {
  const handleApprovalLink = (value: string): boolean => {
    if (!parseApprovalAppLink(value)) return false;
    orgApprovals.refresh();
    showInboxTarget({ kind: "inbox" });
    return true;
  };
  const handleThreadLink = (value: string): boolean => {
    const parsed = parseThreadAppLink(value);
    if (!parsed) return false;
    orgThreads?.refresh();
    showInboxTarget({ kind: "org-thread", server: parsed.server, orgId: parsed.orgId, threadId: parsed.threadId });
    return true;
  };
  app.on("second-instance", (_event, argv, workingDirectory) => {
    windowStartup.activate();
    for (const value of argv) if (!inviteLinkRequests.enqueue(value) && !handleApprovalLink(value) && !handleThreadLink(value)) appInstallRequests.enqueue(value);
    enqueueParsedLaunchCommand(argv, workingDirectory || process.cwd());
  });

  app.on("open-url", (event, url) => { if (inviteLinkRequests.enqueue(url) || handleApprovalLink(url) || handleThreadLink(url) || appInstallRequests.enqueue(url)) event.preventDefault(); });
  for (const value of process.argv) if (!inviteLinkRequests.enqueue(value) && !handleApprovalLink(value)) appInstallRequests.enqueue(value);
  void app.whenReady().then(() => {
    if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient(APP_INSTALL_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
    else app.setAsDefaultProtocolClient(APP_INSTALL_SCHEME);
  });
  configureWebviewGuests((contents) => { browserCdpService.registerWebview(contents); });
  void app.whenReady().then(bootstrap);
}

app.on("window-all-closed", () => {
  if (desktopLifecycle.shouldQuitWhenWindowsClosed()) app.quit();
});

app.on("before-quit", (event) => {
  if (process.env.NORA_DEV_WATCH === "1") {
    console.warn("[nora:before-quit] triggered", new Error("before-quit").stack);
  }
  appShutdown.beforeQuit(event);
});

app.on("activate", () => {
  if (!appShutdown.isQuitting()) windowStartup.activate();
});
