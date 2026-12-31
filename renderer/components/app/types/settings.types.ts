import type { ColorThemeId } from "@shared/types/appearance/colorTheme.types";
import type { AccentColor, ResolvedTheme, TerminalFontId, TerminalThemeId, UiFontId } from "@/components/app/types";
import type {
  AgentCatalogEntry,
  AgentLaunchTargetPreference,
  AgentSkillCatalog,
  AgentSkillSearchResult,
  AiModelCatalogEntry,
  AiProvider,
  AiSimpleTaskSettings,
  AppSettings,
  BrowserCookieProfileSummary,
  ForgeOAuthProviderConfig,
  InstalledIde,
  TerminalShellOption
} from "@shared/appTypes";

/** The notification toggles in General settings; each update changes only the keys it names. */
export type NotificationPreferencesUpdate = Partial<Pick<AppSettings, "agentCompletionNotificationsEnabled" | "otherComputerNotificationsEnabled" | "phonePushNotificationsEnabled">>;

export type DevToastVariant = "info" | "success" | "error";

export type DevToastPayload = {
  variant: DevToastVariant;
  title: string;
  description?: string;
};

export type SettingsDestination = SettingsGroup | { group: SettingsGroup; title: string };

export type SettingsPageProps = {
  initialGroup?: SettingsDestination;
};

export type SettingsRuntimeValue = {
  closeSettingsPage: () => void;
  themeMode: "system" | "light" | "dark";
  updateThemeMode: (mode: "system" | "light" | "dark") => void;
  colorTheme: ColorThemeId;
  updateColorTheme: (colorTheme: ColorThemeId) => void;
  accentColor: AccentColor;
  updateAccentColor: (accentColor: AccentColor) => void;
  uiFontId: UiFontId;
  updateUiFont: (fontId: UiFontId) => void;
  terminalThemeId: TerminalThemeId;
  updateTerminalTheme: (themeId: TerminalThemeId) => void;
  terminalFontId: TerminalFontId;
  updateTerminalFont: (fontId: TerminalFontId) => void;
  resolvedTheme: ResolvedTheme;
  terminalShells: TerminalShellOption[];
  defaultTerminalShellId: string | null;
  updateDefaultTerminalShellId: (shellId: string | null) => void;
  installedIdes: InstalledIde[];
  defaultIdeId: string | null;
  updateDefaultIde: (ideId: string | null) => void;
  forgeOAuthProviders: ForgeOAuthProviderConfig[];
  isLoadingForgeOAuthProviders: boolean;
  githubToken: string;
  githubAccountLabel: string | null;
  updateGithubToken: (token: string) => void;
  connectGithubAccount: () => void;
  disconnectGithubAccount: () => void;
  gitlabToken: string;
  gitlabHost: string;
  gitlabAccountLabel: string | null;
  updateGitlabToken: (token: string) => void;
  updateGitlabHost: (host: string) => void;
  updateGitlabAccountLabel: (label: string | null) => void;
  disconnectGitlabAccount: () => void;
  vercelToken: string;
  vercelAccountLabel: string | null;
  updateVercelToken: (token: string) => void;
  disconnectVercelAccount: () => void;
  appSettings: AppSettings;
  updateFileEditorThemeId: (themeId: AppSettings["fileEditorThemeId"]) => void;
  updateUiFontSize: (size: number) => void;
  glassRestartRequired: boolean;
  previewGlassIntensity: (intensity: number) => void;
  updateGlassIntensity: (intensity: number) => void;
  updateThreadBackdrop: (patch: Partial<AppSettings["threadBackdrop"]>) => void;
  updateHardwareAcceleration: (enabled: boolean) => void;
  updateWorkspaceStateStorageMode: (mode: AppSettings["workspaceStateStorageMode"]) => void;
  updateDefaultAgentLaunchTarget: (launchTarget: AgentLaunchTargetPreference) => void;
  updatePreferredAgentToolId: (toolId: AppSettings["preferredAgentToolId"]) => void;
  updateDefaultSplitViewGrid: (gridColumns: AppSettings["defaultSplitViewGridColumns"], gridRows: AppSettings["defaultSplitViewGridRows"]) => void;
  updateRememberLastSplitViewPerWorkspace: (enabled: boolean) => void;
  updateConfirmSplitViewDelete: (enabled: boolean) => void;
  updateShowWorkspaceSessionTabs: (enabled: boolean) => void;
  canPreviewMacTitleBarChrome: boolean;
  forceMacTitleBarPreview: boolean;
  updateForceMacTitleBarPreview: (enabled: boolean) => void;
  updateLifecycle: (lifecycle: AppSettings["lifecycle"]) => Promise<void>;
  updateAgentCompletionNotifications: (enabled: boolean) => void;
  updateOtherComputerNotifications: (enabled: boolean) => void;
  updatePhonePushNotifications: (enabled: boolean) => void;
  updateNotchIsland: (patch: Partial<AppSettings["notchIsland"]>) => void;
  updateComputerUse: (patch: Partial<AppSettings["computerUse"]>) => void;
  updateObsidian: (patch: Partial<AppSettings["obsidian"]>) => void;
  updateProviderProfiles: (providerProfiles: AppSettings["providerProfiles"]) => Promise<void>;
  updateExternalSecrets: (patch: Partial<AppSettings["externalSecrets"]>) => void;
  updateAnalyticsConsent: (enabled: boolean) => void;
  updateUsageStatistics: (enabled: boolean) => void;
  analyticsAllowedInCurrentRun: boolean;
  usageStatisticsRequireConsent: boolean;
  analyticsDevModeSwitch: string;
  updateOpenInternalBrowserOnNewPortDetection: (enabled: boolean) => void;
  chromeCookieProfiles: BrowserCookieProfileSummary[];
  selectedChromeCookieProfileId: string | null;
  isLoadingChromeCookieProfiles: boolean;
  setSelectedChromeCookieProfileId: (profileId: string) => void;
  reloadChromeCookieProfiles: () => void;
  importChromeBrowserData: (profileId: string) => void;
  updateTerminalPresets: (presets: AppSettings["terminalPresets"]) => void;
  updateTerminalQuickLaunchDefaults: (defaults: AppSettings["terminalQuickLaunchDefaults"]) => void;
  updateAiPreferredProvider: (provider: AiProvider) => void;
  updateAiApiKey: (provider: AiProvider, apiKey: string) => void;
  updateAiModel: (provider: AiProvider, model: string) => void;
  updateVoiceSettings: (voice: AppSettings["voice"]) => void;
  updateAiSimpleTaskSettings: (
    settings: AiSimpleTaskSettings
  ) => void;
  aiModelOptions: Record<AiProvider, AiModelCatalogEntry[]>;
  aiModelLoading: Record<AiProvider, boolean>;
  aiModelError: Record<AiProvider, string | null>;
  refreshAiModels: (provider: AiProvider) => void;
  relaunchApplication: () => void;
  agentCatalog: AgentCatalogEntry[];
  agentSkillCatalogs: AgentSkillCatalog[];
  installTool: (toolId: string) => void;
  toggleToolEnabled: (toolId: string, enabled: boolean) => void;
  refreshAgentCatalog: () => void;
  searchToolSkills: (toolId: string, query: string) => Promise<AgentSkillSearchResult>;
  installToolSkill: (toolId: string, skillReference: string) => Promise<void>;
  removeToolSkill: (toolId: string, skillId: string) => void;
  missingOptionalStartupDependencyCount: number;
  openOnboardingFlow: () => void;
  openStartupDependenciesDialog: () => void;
  workbenchLayout: {
    isWorkspaceSidebarCollapsed: boolean;
    isChangesSidebarCollapsed: boolean;
    sidebarsSwapped: boolean;
    isCliSectionCollapsed: boolean;
    isSkillsSectionCollapsed: boolean;
    isSpecsSectionCollapsed: boolean;
    isLocalTerminalDockCollapsed: boolean;
  };
  updateWorkbenchLayout: (next: Partial<SettingsRuntimeValue["workbenchLayout"]>) => void;
  triggerDevToast?: (payload: DevToastPayload) => void;
};

export type SettingsGroup =
  | "appearance"
  | "general"
  | "workbench"
  | "terminal"
  | "keybindings"
  | "browser"
  | "cli"
  | "threads"
  | "bots"
  | "mcp"
  | "vault"
  | "computerUse"
  | "obsidian"
  | "agentUsage"
  | "skills"
  | "integrations"
  | "organizations"
  | "devices"
  | "updates"
  | "remoteAccess"
  | "ai"
  | "voice"
  | "privacy"
  | "system"
  | "migrate"
  | "notchIsland"
  | "dev";

export type SettingsPageToolSkillSearch = (toolId: string, query: string) => Promise<AgentSkillSearchResult>;
export type WorkspaceLayoutPatch = Partial<SettingsRuntimeValue["workbenchLayout"]>;
export type SettingsPageGroup = SettingsGroup;
export type DevSettingsSectionProps = Pick<SettingsRuntimeValue, "openOnboardingFlow" | "triggerDevToast">;

export interface ProviderProfilesCardProps {
  installedProviderKinds: readonly import("@shared/types/provider/providerKind.types").ProviderKind[];
  onChanged?: () => void;
}

export interface ExternalSecretProvidersCardProps {
  workspaces: readonly { id: string; name: string }[];
}
