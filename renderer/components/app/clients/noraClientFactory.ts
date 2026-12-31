import type { AppGateway } from "@shared/ipc/types/appGateway.types";
import type { NoraBridge } from "@shared/ipc/types/noraBridge.types";

export const NORA_APP_CLIENT_METHODS = [
  "getSnapshot",
  "onStateChanged",
  "onStateDelta"
] as const satisfies readonly (keyof AppGateway)[];

export const NORA_WORKSPACE_CLIENT_METHODS = [
  "chooseProject",
  "focusWorkspace",
  "chooseProjectAtPath",
  "createProjectWorkspace",
  "getDefaultCloneParentDirectory",
  "chooseCloneParentDirectory",
  "listGitHubRepositories",
  "cloneGitHubWorkspace",
  "cancelCloneGitHubWorkspace",
  "onCloneWorkspaceProgress",
  "closeProject",
  "removeProject",
  "refresh",
  "resetWorkspaces",
  "openSshProject",
  "testSshConnection",
  "listRemoteDirectories",
  "mountRemoteProject",
  "connectRemoteProject",
  "unmountRemoteProject",
  "selectProject",
  "listWorkspaceFiles",
  "listWorkspaceDirectories",
  "listWorkspaceTasks",
  "listWorkspaceSpecs",
  "listWorkspaceNotes",
  "resolveWorkspaceStatePath",
  "getWorkspaceTaskBoard",
  "saveWorkspaceTaskBoard",
  "getWorkspaceSplitViews",
  "saveWorkspaceSplitViews",
  "saveWorkspaceTerminalPresets",
  "saveWorkspaceSetupScripts",
  "readWorkspaceFile",
  "readWorkspaceImageFile",
  "readWorkspaceLogo",
  "openWorkspaceFileExternally",
  "writeWorkspaceFile",
  "createWorkspaceDirectory",
  "importBrowserImageToWorkspace",
  "moveWorkspaceFile",
  "deleteWorkspaceFile",
  "searchWorkspaceFiles",
  "archiveExternalHarnessThread",
  "listNoraDetectableContextBundles",
  "importNoraDetectableContextBundle",
  "readNoraDetectableContextBundle",
  "deleteNoraDetectableContextBundle",
  "statWorkspacePath",
  "getWorkspaceGitStatusSummary",
  "checkoutWorkspaceBranch",
  "selectChangesCheckout",
  "setWorkspaceUpstream",
  "selectChange",
  "discardChange",
  "inspectCommit",
  "clearCommitInspection",
  "commitChanges",
  "generateCommitMessage",
  "pullChanges",
  "pushChanges",
  "onWorkspaceTasksChanged",
  "onWorkspaceLoadingProgress"
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_AGENT_CLIENT_METHODS = [
  "createAgent",
  "focusAgent",
  "restartAgent",
  "destroyAgent",
  "sendAgentInput",
  "sendAgentPrompt",
  "sendAgentTerminalInput",
  "getAgentTerminalBuffer",
  "getAgentContextPreview",
  "getAgentContextState",
  "prepareAgentContextHandoff",
  "clearAgentContext",
  "clearAgentTerminal",
  "resizeAgentTerminal"
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_TERMINAL_CLIENT_METHODS = [
  "createTerminal",
  "renameTerminal",
  "focusTerminal",
  "restartTerminal",
  "stopTerminal",
  "clearTerminal",
  "destroyTerminal",
  "openLocalTerminal",
  "getLocalTerminalState",
  "onLocalTerminalStateChanged",
  "onTerminalData",
  "sendTerminalInput",
  "getTerminalBuffer",
  "resizeTerminal",
  "sendWindowEnter",
  "restartLocalTerminal",
  "clearLocalTerminal",
  "destroyLocalTerminal",
  "focusWorktree",
  "removeWorktree"
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_SESSION_CLIENT_METHODS = [
  "createWorktree",
  "listWorktreeBases",
  ...NORA_AGENT_CLIENT_METHODS,
  ...NORA_TERMINAL_CLIENT_METHODS
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_INTEGRATION_CLIENT_METHODS = [
  "getForgeOAuthProviders",
  "startForgeOAuth",
  "verifyGitlabToken",
  "getForgeOverview",
  "getForgeBranchPullRequestStatus",
  "getForgeBranchChanges",
  "getForgeBranchDiff",
  "getForgeWorkItemDetail",
  "getForgeWorkflowRunDetail",
  "getForgeWorkflowJobLog",
  "performForgeWorkItemAction",
  "addForgeWorkItemComment",
  "createForgePullRequest",
  "createForgeIssue",
  "listVercelProjects",
  "listVercelDeployments",
  "redeployVercelDeployment",
  "startVercelRuntimeLogStream",
  "stopVercelRuntimeLogStream",
  "onVercelRuntimeLogEvent"
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_TOOLING_CLIENT_METHODS = [
  "refreshCatalog",
  "installTool",
  "removeTool",
  "searchToolSkills",
  "installToolSkill",
  "removeToolSkill",
  "saveToolConfig",
  "getToolUsage",
  "switchToolAccount",
  "onToolSkillInstallOutput",
  "listAiModels"
] as const satisfies readonly (keyof NoraBridge)[];

export const NORA_SYSTEM_CLIENT_METHODS = [
  "openExternalUrl",
  "copyText",
  "readClipboardText",
  "closeWindow",
  "minimizeWindow",
  "toggleMaximizeWindow",
  "getWindowState",
  "setWindowAppearance",
  "onWindowStateChanged",
  "getDetectedUserIdentity",
  "getAppSettings",
  "onAppSettingsChanged",
  "onWindowSettingsRequest",
  "replyWindowSettings",
  "saveAppSettings",
  "relaunchApplication",
  "getAnalyticsRuntimeConfig",
  "getStartupDependencyReport",
  "installStartupDependency",
  "getLinuxAptSetupStatus",
  "installLinuxAptUpdates",
  "getLinuxUpdateStatus",
  "getReleaseVersionStatus",
  "checkAppRepositoryStarred",
  "starAppRepository",
  "getAutoUpdateStatus",
  "getAutoUpdateTestSupport",
  "simulateAutoUpdateStatus",
  "downloadAppUpdate",
  "installDownloadedUpdate",
  "getLatestReleaseAssets",
  "downloadReleaseAsset",
  "runReleaseInstallerInLocalTerminal",
  "revealFileInFolder",
  "chooseDirectory",
  "onReleaseAssetDownloadProgress",
  "onAutoUpdateStatus",
  "onForgeOAuthDevicePrompt",
  "getInstalledIdes",
  "openProjectInIde",
  "getRemoteConnectionOptions",
  "installRemoteMountSupport",
  "onRemoteMountOutput",
  "listChromeCookieProfiles",
  "importChromeBrowserData",
  "getLocalVoiceSetupStatus",
  "installLocalVoiceModel",
  "getLocalAiModelStatus",
  "getLocalAiRuntimeStatus",
  "installLocalAiModel",
  "installLocalAiRuntime",
  "getVoiceInputReadiness",
  "transcribeVoiceInput",
  "savePastedImage",
  "saveComposerAttachment",
  "readComposerAttachmentThumbnail",
  "showAgentCompletionNotification",
  "onAppClosingProgress",
  "trackAnalytics",
  "scanLocalAgentUsage",
  "getResourceMonitorSnapshot",
  "syncMacApplicationMenu",
  "onMacApplicationMenuCommand"
] as const satisfies readonly (keyof NoraBridge)[];

function getNoraApi(): NoraBridge {
  return (globalThis as typeof globalThis & { nora: NoraBridge }).nora;
}

export function createNoraClient<K extends keyof NoraBridge>(
  methodNames: readonly K[]
): Pick<NoraBridge, K> {
  const client: Partial<NoraBridge> = {};
  const noraApi = getNoraApi() as unknown as Record<string, (...invokeArgs: unknown[]) => unknown>;
  for (const methodName of methodNames) {
    (client as Record<string, unknown>)[methodName as string] = (...args: unknown[]) =>
      noraApi[methodName as string](...args);
  }
  return client as Pick<NoraBridge, K>;
}
