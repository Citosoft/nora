import { ANALYTICS_CHANNELS } from "@shared/analytics/channels";
import { WINDOW_SETTINGS_CHANNELS, windowSettingsRequestSchema, windowSettingsReplySchema } from "@shared/nora-tools/windowSettings";
import type { AutoUpdateStatus, ForgeOAuthDevicePrompt } from "@shared/appTypes";
import type {
  AppClosingProgressPayload,
  RemoteMountOutputPayload,
  SystemBridge,
  WindowState
} from "@shared/ipc/types/systemGateway.types";
import type { MacApplicationMenuCommand, MacApplicationMenuSyncPayload } from "@shared/types/macApplicationMenu.types";
import { MAC_APPLICATION_MENU_COMMAND_CHANNEL } from "@shared/types/macApplicationMenu.types";

import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

export function createSystemBridge(): SystemBridge {
  return {
    openExternalUrl: (url) => invokeIpc("app:open-external-url", url),
    copyText: (text) => invokeIpc("app:copy-text", text),
    readClipboardText: () => invokeIpc("app:read-clipboard-text"),
    closeWindow: () => invokeIpc("window:close"),
    minimizeWindow: () => invokeIpc("window:minimize"),
    toggleMaximizeWindow: () => invokeIpc("window:toggle-maximize"),
    getWindowState: () => invokeIpc("window:get-state"),
    setWindowAppearance: (payload) => invokeIpc("window:set-appearance", payload),
    onWindowStateChanged: (listener) => subscribeToIpcEvent<WindowState>("window:state-changed", listener),
    getDetectedUserIdentity: () => invokeIpc("app:get-detected-user-identity"),
    getAppSettings: () => invokeIpc("app:get-app-settings"),
    onWindowSettingsRequest: (listener) => subscribeToIpcEvent<unknown>(WINDOW_SETTINGS_CHANNELS.request, (input) => {
      const parsed = windowSettingsRequestSchema.safeParse(input);
      if (parsed.success) listener(parsed.data);
    }),
    replyWindowSettings: (reply) => invokeIpc(WINDOW_SETTINGS_CHANNELS.reply, windowSettingsReplySchema.parse(reply)),
    onAppSettingsChanged: (listener) => subscribeToIpcEvent("app:settings-changed", listener),
    saveAppSettings: (settings, baseline) => invokeIpc("app:save-app-settings", settings, baseline),
    relaunchApplication: (options) => invokeIpc("app:relaunch", options),
    getAnalyticsRuntimeConfig: () => invokeIpc(ANALYTICS_CHANNELS.runtimeConfig),
    getStartupDependencyReport: () => invokeIpc("app:get-startup-dependency-report"),
    installStartupDependency: (dependencyId) => invokeIpc("app:install-startup-dependency", dependencyId),
    getLinuxAptSetupStatus: () => invokeIpc("app:get-linux-apt-setup-status"),
    installLinuxAptUpdates: () => invokeIpc("app:install-linux-apt-updates"),
    getLinuxUpdateStatus: () => invokeIpc("app:get-linux-update-status"),
    getReleaseVersionStatus: () => invokeIpc("app:get-release-version-status"),
    checkAppRepositoryStarred: () => invokeIpc("app:check-app-repository-starred"),
    starAppRepository: () => invokeIpc("app:star-app-repository"),
    getAutoUpdateStatus: () => invokeIpc("app:get-auto-update-status"),
    getAutoUpdateTestSupport: () => invokeIpc("app:get-auto-update-test-support"),
    simulateAutoUpdateStatus: (target) => invokeIpc("app:simulate-auto-update-status", target),
    downloadAppUpdate: () => invokeIpc("app:download-app-update"),
    installDownloadedUpdate: () => invokeIpc("app:install-downloaded-update"),
    getLatestReleaseAssets: () => invokeIpc("app:get-latest-release-assets"),
    downloadReleaseAsset: (payload) => invokeIpc("app:download-release-asset", payload),
    runReleaseInstallerInLocalTerminal: () => invokeIpc("app:run-release-installer-in-local-terminal"),
    revealFileInFolder: (filePath) => invokeIpc("app:reveal-file-in-folder", filePath),
    chooseDirectory: (options) => invokeIpc("app:choose-directory", options),
    onReleaseAssetDownloadProgress: (listener) =>
      subscribeToIpcEvent("release-asset-download:progress", listener),
    onAutoUpdateStatus: (listener) => subscribeToIpcEvent<AutoUpdateStatus>("auto-update:status", listener),
    onForgeOAuthDevicePrompt: (listener) =>
      subscribeToIpcEvent<ForgeOAuthDevicePrompt>("forge-oauth:device-prompt", listener),
    getInstalledIdes: () => invokeIpc("app:get-installed-ides"),
    openProjectInIde: (ideId, projectPath) => invokeIpc("app:open-project-in-ide", ideId, projectPath),
    getRemoteConnectionOptions: () => invokeIpc("app:get-remote-connection-options"),
    installRemoteMountSupport: () => invokeIpc("app:install-remote-mount-support"),
    onRemoteMountOutput: (listener) =>
      subscribeToIpcEvent<RemoteMountOutputPayload>("remote-mount:output", listener),
    listChromeCookieProfiles: () => invokeIpc("app:list-chrome-cookie-profiles"),
    importChromeBrowserData: (profileId) => invokeIpc("app:import-chrome-browser-data", profileId),
    getLocalVoiceSetupStatus: (modelId) => invokeIpc("app:get-local-voice-setup-status", modelId),
    installLocalVoiceModel: (modelId) => invokeIpc("app:install-local-voice-model", modelId),
    getLocalAiModelStatus: (modelId) => invokeIpc("app:get-local-ai-model-status", modelId),
    getLocalAiRuntimeStatus: () => invokeIpc("app:get-local-ai-runtime-status"),
    installLocalAiModel: (modelId) => invokeIpc("app:install-local-ai-model", modelId),
    installLocalAiRuntime: () => invokeIpc("app:install-local-ai-runtime"),
    getVoiceInputReadiness: () => invokeIpc("app:get-voice-input-readiness"),
    transcribeVoiceInput: (payload) => invokeIpc("app:transcribe-voice-input", payload),
    readComposerAttachmentThumbnail: (filePath) => invokeIpc("app:read-composer-attachment-thumbnail", filePath),
    saveComposerAttachment: (payload) => invokeIpc("app:save-composer-attachment", payload),
    savePastedImage: (payload) => invokeIpc("app:save-pasted-image", payload),
    showAgentCompletionNotification: (payload) => invokeIpc("app:show-agent-completion-notification", payload),
    onAppClosingProgress: (listener) =>
      subscribeToIpcEvent<AppClosingProgressPayload>("app:closing-progress", listener),
    trackAnalytics: (event) => invokeIpc(ANALYTICS_CHANNELS.track, event),
    scanLocalAgentUsage: (request) => invokeIpc("app:scan-local-agent-usage", request),
    getResourceMonitorSnapshot: () => invokeIpc("app:get-resource-monitor-snapshot"),
    syncMacApplicationMenu: (payload: MacApplicationMenuSyncPayload) => invokeIpc("app:sync-mac-application-menu", payload),
    onMacApplicationMenuCommand: (listener: (command: MacApplicationMenuCommand) => void) =>
      subscribeToIpcEvent<MacApplicationMenuCommand>(MAC_APPLICATION_MENU_COMMAND_CHANNEL, listener)
  };
}
