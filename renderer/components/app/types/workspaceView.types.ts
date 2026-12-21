import type { Dispatch, SetStateAction } from "react";
import type { LibraryGrouping } from "./library.types";
import type { SidebarPreferences, WorkspaceNavigationValue, WorkspaceToolId } from "./workspaceNavigation.types";

export type WorkspaceDocumentKind = "notes" | "specs" | "obsidian";

export interface WorkspaceViewPreferences {
  activeTool: WorkspaceToolId | null;
  terminalId: string | null;
  browserTabId: string | null;
  documentPath: string | null;
  documentKind: WorkspaceDocumentKind;
  taskPath: string | null;
  libraryGrouping: LibraryGrouping;
}

export interface WorkspaceViewStoreInput {
  preferences: SidebarPreferences;
  setPreferences: Dispatch<SetStateAction<SidebarPreferences>>;
}

export type WorkspaceToolNavigation = Pick<WorkspaceNavigationValue, "route" | "openedTools" | "globalHomeOpen" | "openGlobalHome" | "closeGlobalHome" | "openTool" | "closeTool" | "returnToThread">;
