import type {
  BrowserTabState,
  FileEditorState,
  ForgeViewerTabState,
  UiState
} from "@/components/app/types";
import type { useWorkspaceSplitViews } from "@/components/app/hooks/useWorkspaceSplitViews";

type WorkspaceSplitViewsBundle = ReturnType<typeof useWorkspaceSplitViews>;
import type {
  AgentSession,
  ChangeEntry,
  TerminalSession,
  WorkspaceSplitView,
  WorkspaceSplitViewCollection,
  WorkspaceSummary
} from "@shared/appTypes";

import type { WorkspaceSessionViewsHandle } from "@/components/app/types/workspaceSessionViewsHandle.types";

export type UseAppRootSessionSurfaceLayoutArgs = {
  uiState: UiState;
  fileEditorState: FileEditorState | null;
  activeWorkspaceContentTab: "file" | "diff" | null;
  isCenterDiffExpanded: boolean;
  isCenterFullDiffExpanded: boolean;
  selectedChange: ChangeEntry | null;
  workspaceSplitViews: WorkspaceSplitViewsBundle["workspaceSplitViews"];
  saveWorkspaceSplitViews: WorkspaceSplitViewsBundle["saveWorkspaceSplitViews"];
  defaultGridColumns: WorkspaceSplitView["gridColumns"];
  defaultGridRows: WorkspaceSplitView["gridRows"];
  rememberLastViewPerWorkspace: boolean;
  confirmDeleteView: boolean;
  captureError: (error: unknown) => void;
};

export type UseAppRootSessionSurfaceLayoutResult = {
  focusedAgent: AgentSession | null;
  focusedTerminal: TerminalSession | null;
  focusedWorkspace: WorkspaceSummary | null;
  focusedBrowserTab: BrowserTabState | null;
  focusedForgeViewerTab: ForgeViewerTabState | null;
  hasActiveWorkspace: boolean;
  activeSplitViewCollection: WorkspaceSplitViewCollection;
  shouldShowProjectSelectorScreen: boolean;
  splitViewsLoading: boolean;
  splitViewsErrorMessage: string | null;
  workspaceSessionViews: WorkspaceSessionViewsHandle;
};
