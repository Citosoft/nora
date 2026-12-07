import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type {
  DiscoveredObsidianVault,
  ObsidianNoteDetail,
  ObsidianNoteSummary,
  ObsidianSearchHit,
  ObsidianWriteResult,
  ResolvedObsidianWorkspaceTarget
} from "@shared/types/obsidian/obsidian.types";
import type { ObsidianSettings, ObsidianVaultConfig } from "@shared/types/obsidian/settings.types";

export interface ObsidianListNotesInput {
  vaultId?: string;
  folder?: string;
  tag?: string;
  limit?: number;
}

export interface ObsidianSearchInput {
  query: string;
  vaultId?: string;
  folder?: string;
  limit?: number;
}

export interface ObsidianReadNoteInput {
  path: string;
  vaultId?: string;
}

export interface ObsidianWriteNoteInput {
  path: string;
  content: string;
  vaultId?: string;
  frontmatter?: Record<string, string | number | boolean | string[]>;
  overwrite?: boolean;
}

export interface ObsidianAppendNoteInput {
  path: string;
  content: string;
  vaultId?: string;
  heading?: string;
  createIfMissing?: boolean;
}

export interface ObsidianVaultStructure {
  folders: string[];
  notes: string[];
}

export interface ObsidianVaultService {
  isEnabled(): boolean;
  getSettings(): ObsidianSettings;
  listVaults(): ObsidianVaultConfig[];
  resolveWorkspaceTarget(projectId: string | null | undefined): ResolvedObsidianWorkspaceTarget | null;
  discoverLocalVaults(): Promise<DiscoveredObsidianVault[]>;
  listVaultStructure(vaultId: string): Promise<ObsidianVaultStructure>;
  createFolder(vaultId: string, folderPath: string): Promise<string>;
  listNotes(input: ObsidianListNotesInput, projectId?: string | null): Promise<{
    vaultId: string;
    vaultName: string;
    folder: string | null;
    notes: ObsidianNoteSummary[];
  }>;
  searchNotes(input: ObsidianSearchInput, projectId?: string | null): Promise<{
    vaultId: string;
    vaultName: string;
    folder: string | null;
    hits: ObsidianSearchHit[];
  }>;
  readNote(input: ObsidianReadNoteInput, projectId?: string | null): Promise<ObsidianNoteDetail>;
  writeNote(input: ObsidianWriteNoteInput, projectId?: string | null): Promise<ObsidianWriteResult>;
  appendNote(input: ObsidianAppendNoteInput, projectId?: string | null): Promise<ObsidianWriteResult>;
  readPinnedNotesDigest(projectId: string | null | undefined, maxChars?: number): Promise<string | null>;
}

export interface ObsidianIpcDeps {
  ipc: Pick<IpcMain, "handle" | "removeHandler">;
  isAllowedSender: (event: IpcMainInvokeEvent) => boolean;
  service: ObsidianVaultService;
  pickFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
}
