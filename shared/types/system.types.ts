import { DEFAULT_TRIAGE_LIMITS } from "../focus/limits";
import type { AiSettings } from "./ai.types";
import type { AnalyticsConsentStatus } from "./analytics.types";
import type { FileEditorThemeId } from "./fileEditorTheme.types";
import type { ThreadBackdropSettings } from "./threadBackdrop.types";
import type { NotchIslandSettings } from "./island/island.types";
import type { ComputerUseSettings } from "./computer-use/settings.types";
import { DEFAULT_COMPUTER_USE_SETTINGS } from "../computer-use/settings";
import type { ObsidianSettings } from "./obsidian/settings.types";
import { DEFAULT_OBSIDIAN_SETTINGS } from "../obsidian/settings";
import type { ProviderProfileConfig } from "./providers/providerInstances.types";
import { DEFAULT_EXTERNAL_SECRETS_SETTINGS } from "../secrets/externalProviders";
import type { ExternalSecretsSettings } from "./secrets/externalSecretProviders.types";
import type { VoiceSettings } from "./voice.types";
import { DEFAULT_VOICE_SETTINGS } from "../voice/settings";
import type { Personalization } from "./personalization/roles.types";
import type { UiFontSize } from "../appearance/fontSize";
import { DEFAULT_UI_FONT_SIZE } from "../appearance/fontSize";
import { DEFAULT_GLASS_INTENSITY } from "../appearance/glassIntensity";

export type Screen = "project-selector" | "workspace";

export type AgentStatus =
  | "starting"
  | "running"
  | "stopped"
  | "idle"
  | "error";

export type AgentMode = "read" | "write";

export type TerminalStatus =
  | "starting"
  | "running"
  | "stopped"
  | "error";

export interface TerminalShellOption {
  id: string;
  label: string;
  executable: string;
}

export type InstallStatus =
  | "idle"
  | "running"
  | "installed"
  | "error";

export interface AgentAuthField {
  key: string;
  label: string;
  placeholder?: string;
  helpText?: string;
}

export interface AgentToolConfig {
  values: Record<string, string>;
  updatedAt: string | null;
}

/** Extra provider-reported facts shown as label/value rows (plan, credits, limit status). */
export interface ToolUsageDetail {
  label: string;
  value: string;
}

/** The reset cadence of a usage window: the rolling ~5-hour session, the weekly cap, or a billing month. */
export type ToolUsagePeriod = "session" | "weekly" | "monthly";

/** One rate-limit or billing window, normalized in main so the renderer never parses provider output. */
export interface ToolUsageWindow {
  id: string;
  period: ToolUsagePeriod;
  label: string;
  /** One-or-two letter tag for the compact usage readout (e.g. "S", "W", "M"). */
  shortLabel: string;
  percentLeft: number;
  resetsLabel: string | null;
}

export interface ToolUsageInfo {
  status: "available" | "unavailable" | "error";
  title: string;
  /** Primary windows first; the sidebar readout shows the first two. */
  windows: ToolUsageWindow[];
  account: string | null;
  /** Plain-text transcript of what was read, for the tool details panel. */
  lines: string[];
  /** User-facing reason usage could not be read (signed out, expired, rate limited). */
  notice?: string;
  details?: ToolUsageDetail[];
  rawOutput?: string;
  fetchedAt: string;
}

export type ReleaseVersionStatus =
  | {
      kind: "error";
      currentVersion: string;
      message: string;
      releaseUrl: string;
    }
  | {
      kind: "up-to-date";
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
    }
  | {
      kind: "available";
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
      releaseNotes?: string | null;
    };

export type AutoUpdateStatus =
  | {
      kind: "available";
      currentVersion: string;
      latestVersion: string;
      releaseNotes?: string | null;
      releaseUrl?: string;
    }
  | {
      kind: "unsupported";
      currentVersion: string;
      reason: string;
    }
  | {
      kind: "idle" | "checking" | "up-to-date";
      currentVersion: string;
      latestVersion: string | null;
    }
  | {
      kind: "downloading";
      currentVersion: string;
      latestVersion: string | null;
      releaseNotes: string | null;
      releaseUrl?: string;
      /** 0–100 from the updater; omitted until the first `download-progress` event. */
      downloadProgressPercent?: number;
    }
  | {
      kind: "downloaded";
      currentVersion: string;
      latestVersion: string | null;
      releaseNotes: string | null;
      releaseUrl?: string;
    }
  | {
      kind: "installing";
      currentVersion: string;
      latestVersion: string | null;
    }
  | {
      kind: "error";
      currentVersion: string;
      latestVersion: string | null;
      message: string;
    };

export type AutoUpdateTestTarget =
  | "available"
  | "idle"
  | "checking"
  | "downloading"
  | "downloaded"
  | "up-to-date"
  | "error";

export interface AutoUpdateTestSupport {
  enabled: boolean;
}

export interface ReleaseAssetSummary {
  name: string;
  downloadUrl: string;
  sizeBytes: number;
  contentType: string | null;
}

export type LatestReleaseAssetsResult =
  | {
      kind: "success";
      latestVersion: string;
      releaseUrl: string;
      assets: ReleaseAssetSummary[];
    }
  | {
      kind: "error";
      message: string;
    };

export type ReleaseAssetDownloadResult =
  | {
      kind: "success";
      filePath: string;
      fileName: string;
    }
  | {
      kind: "error";
      message: string;
    };

export interface ReleaseAssetDownloadProgressPayload {
  fileName: string;
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

export type LinuxUpdateStatus =
  | {
      kind: "unsupported";
      currentVersion: string;
      updateCommand: string;
      reason: string;
    }
  | {
      kind: "error";
      currentVersion: string;
      updateCommand: string;
      message: string;
      releaseUrl: string;
    }
  | {
      kind: "up-to-date";
      currentVersion: string;
      latestVersion: string;
      updateCommand: string;
      releaseUrl: string;
    }
  | {
      kind: "available";
      currentVersion: string;
      latestVersion: string;
      updateCommand: string;
      releaseUrl: string;
    };

export type LinuxAptSetupStatus =
  | {
      kind: "unsupported";
      reason: string;
      repoUrl: string;
      sourceEntry: string;
      keyringPath: string;
      sourceListPath: string;
      manualCommands: string[];
    }
  | {
      kind: "configured";
      repoUrl: string;
      sourceEntry: string;
      keyringPath: string;
      sourceListPath: string;
      manualCommands: string[];
    }
  | {
      kind: "missing";
      repoUrl: string;
      sourceEntry: string;
      keyringPath: string;
      sourceListPath: string;
      pkexecAvailable: boolean;
      manualCommands: string[];
    };

export interface TerminalPreset {
  id: string;
  name: string;
  shellId?: string | null;
  workingDirectory: string;
  commands: string[];
}

export type TerminalQuickLaunchTarget = "session-default" | "root";

export interface TerminalQuickLaunchDefaults {
  name: string;
  target: TerminalQuickLaunchTarget;
}

export type WorkspaceStateStorageMode = "home" | "repo";
export type AgentLaunchTargetPreference =
  | "current-branch"
  | "new"
  | "existing"
  | "branch-existing"
  | "branch-new";

/** How the desktop app behaves around its window and the OS session. Device-local: never synced between computers. */
export interface DesktopLifecycleSettings {
  /** Closing the window hides Nora to the tray/menu bar instead of stopping it. Remote access forces this on. */
  keepRunningInBackground: boolean;
  launchAtLogin: boolean;
  /** Stops the computer going to sleep on its own while Nora Relay is active. Has no effect when it is off. */
  keepAwakeWithRelay: boolean;
}

export interface AppSettings {
  personalization: Personalization;
  lifecycle: DesktopLifecycleSettings;
  hardwareAccelerationEnabled: boolean;
  workspaceStateStorageMode: WorkspaceStateStorageMode;
  defaultAgentLaunchTarget: AgentLaunchTargetPreference;
  preferredAgentToolId: string | null;
  defaultSplitViewGridColumns: 1 | 2 | 3 | 4;
  defaultSplitViewGridRows: 1 | 2;
  rememberLastSplitViewPerWorkspace: boolean;
  confirmSplitViewDelete: boolean;
  showWorkspaceSessionTabs: boolean;
  agentCompletionNotificationsEnabled: boolean;
  /** Also notify on this computer when one of the account's other computers needs the user. Kept on this computer, not synced. */
  otherComputerNotificationsEnabled: boolean;
  /** Push to the user's phones (through the control plane) when a thread finishes or needs them. */
  phonePushNotificationsEnabled: boolean;
  /** Opt-in to detailed analytics. Only the user may change it; agents can read it but not set it. */
  analyticsConsentStatus: AnalyticsConsentStatus;
  /** False once the user objects to anonymous usage statistics; also stops detailed analytics. */
  usageStatisticsEnabled: boolean;
  openInternalBrowserOnNewPortDetection: boolean;
  browserDataImportPromptSeen: boolean;
  linuxAptSetupPromptDismissed: boolean;
  fileEditorThemeId: FileEditorThemeId;
  uiFontSize: UiFontSize;
  glassIntensity: number;
  threadBackdrop: ThreadBackdropSettings;
  /** macOS only: the island around the MacBook notch that shows active threads. */
  notchIsland: NotchIslandSettings;
  /** Opt-in OS desktop computer-use settings (per-window authorized via cua-driver). */
  computerUse: ComputerUseSettings;
  /** Native local Obsidian vault integration (vaults, default vault, and per-workspace bindings). */
  obsidian: ObsidianSettings;
  /** Additional global provider profiles (e.g. Work, Client) with isolated logins and env overrides. */
  providerProfiles: ProviderProfileConfig[];
  /** External secret providers (e.g. 1Password CLI, host environment) and mapped secret references. */
  externalSecrets: ExternalSecretsSettings;
  terminalQuickLaunchDefaults: TerminalQuickLaunchDefaults;
  terminalPresets: TerminalPreset[];
  ai: AiSettings;
  voice: VoiceSettings;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  personalization: { defaultRole: null, workspaceRoles: {} },
  lifecycle: { keepRunningInBackground: false, launchAtLogin: false, keepAwakeWithRelay: true },
  hardwareAccelerationEnabled: true,
  workspaceStateStorageMode: "repo",
  defaultAgentLaunchTarget: "new",
  preferredAgentToolId: null,
  defaultSplitViewGridColumns: 2,
  defaultSplitViewGridRows: 2,
  rememberLastSplitViewPerWorkspace: true,
  confirmSplitViewDelete: true,
  showWorkspaceSessionTabs: true,
  agentCompletionNotificationsEnabled: true,
  otherComputerNotificationsEnabled: true,
  phonePushNotificationsEnabled: true,
  analyticsConsentStatus: "unknown",
  usageStatisticsEnabled: true,
  openInternalBrowserOnNewPortDetection: false,
  browserDataImportPromptSeen: false,
  linuxAptSetupPromptDismissed: false,
  fileEditorThemeId: "default",
  uiFontSize: DEFAULT_UI_FONT_SIZE,
  glassIntensity: DEFAULT_GLASS_INTENSITY,
  threadBackdrop: { animated: true, scope: "all" },
  notchIsland: { enabled: true, alwaysShow: false, size: "notch" },
  computerUse: DEFAULT_COMPUTER_USE_SETTINGS,
  obsidian: DEFAULT_OBSIDIAN_SETTINGS,
  providerProfiles: [],
  externalSecrets: DEFAULT_EXTERNAL_SECRETS_SETTINGS,
  terminalQuickLaunchDefaults: {
    name: "Terminal",
    target: "session-default"
  },
  terminalPresets: [],
  ai: {
    preferredProvider: "openai",
    apiKeys: {
      openai: "",
      google: "",
      anthropic: ""
    },
    modelByProvider: {
      openai: "gpt-4o-mini",
      google: "gemini-2.5-flash",
      anthropic: "claude-3-5-haiku-latest"
    },
    homeMailSources: {},
    homeTriageEnabled: false,
    homeTriageLimits: DEFAULT_TRIAGE_LIMITS,
    simpleTaskProvider: "cloud",
    localLlmModelId: "qwen2.5-0.5b-instruct",
    runtimeModelByProvider: { codex: null, claude: null },
    memoryReview: { provider: "claude", runtimeModel: null }
  },
  voice: DEFAULT_VOICE_SETTINGS
};

export type BrowserDataImportResult =
  | {
      ok: true;
      importedCookies: number;
      skippedCookies: number;
      domains: string[];
    }
  | {
      ok: false;
      reason: string;
    };

export interface BrowserCookieProfileSummary {
  id: string;
  label: string;
  totalCookies: number;
  encryptedCookies: number;
  plaintextCookies: number;
}

export interface AgentCompletionNotificationPayload {
  agentId: string;
  title: string;
  body: string;
}

export interface InstalledIde {
  id: string;
  name: string;
  executablePath: string;
  iconDataUrl: string | null;
}
