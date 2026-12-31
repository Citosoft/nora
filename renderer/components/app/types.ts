import type { ChangesPanelTab } from "@/components/app/types/changesPanelTab.types";
import type {
  AppState,
  CreateTerminalPayload,
  ForgeWorkItemKind,
  WorkspaceNoteSummary,
  WorkspaceSpecSummary,
  WorkspaceSplitViewCollection,
  WorkspaceTaskBoard,
  WorkspaceTaskSummary
} from "@shared/appTypes";
import type { WindowState } from "@shared/ipc/types/systemGateway.types";
import type { WorkspaceFileViewKind } from "@shared/types/workspaceFile.types";

export type WindowUiState = WindowState;

export type ToolPopoverState = {
  toolId: string;
  top: number;
  left: number;
};

export type ThemeMode = "system" | "light" | "dark";

export type ResolvedTheme = "light" | "dark";

export type UiFontId =
  | "system"
  | "sf-pro"
  | "inter"
  | "geist"
  | "manrope"
  | "dm-sans"
  | "space-grotesk"
  | "outfit"
  | "plus-jakarta-sans";

export type { AccentColor } from "@shared/types/appearance/accentColor.types";

export type TerminalThemeId =
  | "app"
  | "vscode-dark"
  | "dracula"
  | "solarized-dark"
  | "solarized-light";

export type TerminalFontId =
  | "ibm-plex-mono"
  | "jetbrains-mono"
  | "fira-code"
  | "cascadia-mono"
  | "source-code-pro"
  | "space-mono";

export type StatusBarEntry = {
  id: number;
  message: string;
  loading: boolean;
};

export type TerminalSubmission = {
  nonce: number;
  value: string;
};

export type FileEditorTab = {
  projectId: string;
  path: string;
  rootPath: string | null;
  kind: WorkspaceFileViewKind;
  content: string;
  savedContent: string;
  imageDataUrl: string | null;
  imageMimeType: string | null;
  isLoading: boolean;
  isSaving: boolean;
  errorMessage: string | null;
  /** When true, content is not persisted via workspace write (e.g. Nora metadata preview). */
  isReadOnly?: boolean;
};

export type FileEditorState = {
  activePath: string;
  tabs: FileEditorTab[];
};

export type CreateTerminalDialogDefaults = {
  name?: string;
  shellId?: string;
  target?: CreateTerminalPayload["target"];
  launchConfig: CreateTerminalPayload["launchConfig"];
};

export type BrowserTabStatus = "starting" | "running" | "error";

export type BrowserTabState = {
  id: string;
  projectId: string;
  title: string;
  faviconUrl: string | null;
  history: string[];
  historyIndex: number;
  status: BrowserTabStatus;
  /** True when opened by an agent MCP tool; mounts a live `<webview>` even on `about:blank`. */
  agentControlled?: boolean;
  /** Correlation id assigned by `browser_open` so `browser_close` can close agent-opened visible tabs. */
  agentTabId?: string;
};

export type ForgeViewerTabState = {
  id: string;
  projectId: string;
  kind: ForgeWorkItemKind | "workflow_run";
  number: number;
  title: string;
  forgeRepoHostOverride: string | null;
  forgeRepoFullNameOverride: string | null;
};

export type StoredBrowserTabsState = {
  tabs: BrowserTabState[];
  focusedTabId: string | null;
};

export type StoredForgeViewerTabsState = {
  tabs: ForgeViewerTabState[];
  focusedTabId: string | null;
};

export type StoredFileEditorTabState = {
  projectId: string;
  path: string;
  rootPath: string | null;
};

export type StoredFileEditorState = {
  tabs: StoredFileEditorTabState[];
  activePath: string | null;
};

export type StoredWorkspaceContentState = {
  activeWorkspaceContentTab: "file" | "diff" | null;
  fileEditor: StoredFileEditorState | null;
};

export type StoredUiLayout = {
  isWorkspaceSidebarCollapsed: boolean;
  isChangesSidebarCollapsed: boolean;
  /** When true, the Changes sidebar is on the left and the workspace sidebar on the right. */
  sidebarsSwapped: boolean;
  workspaceSidebarWidth: number;
  changesSidebarWidth: number;
  activeChangesPanelTab: ChangesPanelTab;
  collapsedWorkspaceIds: Record<string, boolean>;
  isTasksSectionCollapsed: boolean;
  isCliSectionCollapsed: boolean;
  isSkillsSectionCollapsed: boolean;
  isSpecsSectionCollapsed: boolean;
  isLocalTerminalDockCollapsed: boolean;
  localTerminalDockWidth: number;
};

export type UiState = {
  workspaceToolRequest: import("@/components/app/types/workspaceNavigation.types").WorkspaceToolRequest | null;
  snapshot: AppState | null;
  activeErrorMessage: string | null;
  showAddWorkspaceModal: boolean;
  showComputerWorkspaceModal: boolean;
  showCreateTerminalModal: boolean;
  createTerminalDefaults: CreateTerminalDialogDefaults | null;
  showAboutDialog: boolean;
  showKeyboardShortcutsDialog: boolean;
  showResourceMonitorDialog: boolean;
  showWorkspaceSwitcherDialog: boolean;
  removeMissingWorkspaceRoot: string | null;
  showResetWorkspacesDialog: boolean;
  workspaceTerminalPresetsProjectId: string | null;
  browserTabs: BrowserTabState[];
  focusedBrowserTabId: string | null;
  forgeViewerTabs: ForgeViewerTabState[];
  focusedForgeViewerTabId: string | null;
  installCommandDrafts: Record<string, string>;
};

export type WorkspaceLoadingState = {
  token: number;
  projectId: string;
  projectName: string;
  targetLabel: string;
  detail: string;
  command: string | null;
  kind: "local" | "ssh";
};

export type AppView = "main" | "settings";

export type WorkspaceFileTreeState = {
  rootPath: string | null;
  paths: string[];
  directoryPaths: string[];
  isLoading: boolean;
  errorMessage: string | null;
};

export type WorkspaceTasksState = Record<string, {
  tasks: WorkspaceTaskSummary[];
  isLoading: boolean;
  errorMessage: string | null;
}>;

export type WorkspaceSpecsState = Record<string, {
  specs: WorkspaceSpecSummary[];
  isLoading: boolean;
  errorMessage: string | null;
}>;

export type WorkspaceNotesState = Record<string, {
  notes: WorkspaceNoteSummary[];
  isLoading: boolean;
  errorMessage: string | null;
}>;

export type WorkspaceTaskBoardsState = Record<string, {
  board: WorkspaceTaskBoard;
  isLoading: boolean;
  errorMessage: string | null;
}>;

export type WorkspaceSplitViewsState = Record<string, {
  collection: WorkspaceSplitViewCollection;
  isLoading: boolean;
  errorMessage: string | null;
}>;

export type TaskEditorState = {
  projectId: string;
  projectName: string;
  projectRootPath: string;
  title: string;
  path: string;
  completed: boolean;
  updatedAt: string | null;
  boardSectionTitle: string | null;
  content: string;
  savedContent: string;
  isCreating: boolean;
  isLoading: boolean;
  isSaving: boolean;
  errorMessage: string | null;
};

export type TaskBoardViewMode = "hub" | "board";

export type StoredVercelWorkspaceLink = {
  vercelProjectId: string;
  teamId: string | null;
};

export type StoredVercelWorkspaceLinks = Record<string, StoredVercelWorkspaceLink>;

export type StoredWorkspaceSplitViewSelections = Record<string, string>;
