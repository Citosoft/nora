import type {
  DiscoveredObsidianVault,
  ObsidianNoteDetail,
  ObsidianNoteSummary,
  ObsidianWriteResult
} from "@shared/types/obsidian/obsidian.types";
import type { ObsidianVaultConfig } from "@shared/types/obsidian/settings.types";

export interface ObsidianBridge {
  discoverVaults(): Promise<DiscoveredObsidianVault[]>;
  pickVaultFolder(): Promise<ObsidianVaultConfig | null>;
  listVaultStructure(vaultId: string): Promise<{ folders: string[]; notes: string[] }>;
  createFolder(vaultId: string, folderPath: string): Promise<string>;
  listNotes(projectId: string, options?: { folder?: string; limit?: number }): Promise<{
    vaultId: string;
    vaultName: string;
    folder: string | null;
    notes: ObsidianNoteSummary[];
  }>;
  readNote(projectId: string, notePath: string): Promise<ObsidianNoteDetail>;
  writeNote(projectId: string, notePath: string, content: string, options?: { overwrite?: boolean }): Promise<ObsidianWriteResult>;
  openNote(vaultName: string, notePath: string): Promise<void>;
}
