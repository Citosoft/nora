import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ObsidianVaultService } from "@main/types/obsidian/obsidian.types";
import type { ForgeOverview, ForgeRequestOptions } from "@shared/types/integrations.types";

export interface GitDirtyDeps {
  status?(cwd: string): Promise<string>;
  now?: () => number;
}

export interface ForgeSignalsDeps {
  getForgeOverview(projectId: string, options: ForgeRequestOptions): Promise<ForgeOverview>;
}

export interface ObsidianSignalsDeps {
  obsidian: Pick<ObsidianVaultService, "isEnabled" | "listNotes" | "readNote" | "resolveWorkspaceTarget">;
  now?: () => number;
}

export interface ConnectorSignalsDeps {
  connectors: ConnectorToolAccess;
}

export interface CollectSignalsDeps {
  workspaces(): readonly FocusWorkspace[];
  connectors: ConnectorToolAccess;
  forge?: ForgeSignalsDeps;
  obsidian?: ObsidianSignalsDeps["obsidian"];
  git?: GitDirtyDeps;
  now?: () => number;
}

export type SignalCollector = (workspaces: readonly FocusWorkspace[]) => Promise<ExternalCandidate[]>;
