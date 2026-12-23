import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ForgeTriage } from "@main/types/forgeTriage.types";
import type { ObsidianVaultService } from "@main/types/obsidian/obsidian.types";
import type { UnreadRepository } from "@shared/types/focus/home.types";
import type { ForgeCredentials } from "@shared/types/integrations.types";

export interface GitDirtyDeps {
  status?(cwd: string): Promise<string>;
  now?: () => number;
}

export interface ForgeSignalsDeps {
  getForgeTriage(projectId: string, credentials: ForgeCredentials): Promise<ForgeTriage>;
  timeoutMs?: number;
}

export interface RepositorySignals {
  attention: ExternalCandidate[];
  activity: ExternalCandidate[];
  unread: UnreadRepository | null;
}

export interface ForgeSignals {
  candidates: ExternalCandidate[];
  unread: UnreadRepository[];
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
