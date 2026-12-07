import { ipcRenderer } from "electron";
import { obsidianGatewayChannel, obsidianGatewayReplySchema } from "@shared/obsidian/contracts";
import type { ObsidianBridge } from "@shared/ipc/types/obsidianGateway.types";

async function invokeObsidian(payload: unknown) {
  const raw: unknown = await ipcRenderer.invoke(obsidianGatewayChannel, payload);
  const parsed = obsidianGatewayReplySchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Received an invalid Obsidian reply from Nora.");
  }
  if (!parsed.data.ok) {
    throw new Error(parsed.data.message);
  }
  return parsed.data;
}

export function createObsidianBridge(): ObsidianBridge {
  return {
    async discoverVaults() {
      const reply = await invokeObsidian({ kind: "discover-vaults" });
      return reply.vaults ?? [];
    },
    async pickVaultFolder() {
      const reply = await invokeObsidian({ kind: "pick-vault-folder" });
      return reply.pickedVault ?? null;
    },
    async listVaultStructure(vaultId: string) {
      const reply = await invokeObsidian({ kind: "list-vault-structure", vaultId });
      return {
        folders: reply.folders ?? [],
        notes: reply.notes ?? []
      };
    },
    async createFolder(vaultId: string, folderPath: string) {
      const reply = await invokeObsidian({ kind: "create-folder", vaultId, folderPath });
      if (!reply.createdFolder) {
        throw new Error("Could not create the Obsidian folder.");
      }
      return reply.createdFolder;
    },
    async listNotes(projectId: string, options?: { folder?: string; limit?: number }) {
      const reply = await invokeObsidian({
        kind: "list-notes",
        projectId,
        ...(options?.folder !== undefined ? { folder: options.folder } : {}),
        ...(options?.limit !== undefined ? { limit: options.limit } : {})
      });
      if (!reply.noteList) {
        throw new Error("Could not list Obsidian notes.");
      }
      return reply.noteList;
    },
    async readNote(projectId: string, notePath: string) {
      const reply = await invokeObsidian({ kind: "read-note", projectId, notePath });
      if (!reply.noteDetail) {
        throw new Error("Could not read Obsidian note.");
      }
      return reply.noteDetail;
    },
    async writeNote(projectId: string, notePath: string, content: string, options?: { overwrite?: boolean }) {
      const reply = await invokeObsidian({
        kind: "write-note",
        projectId,
        notePath,
        content,
        ...(options?.overwrite !== undefined ? { overwrite: options.overwrite } : {})
      });
      if (!reply.writeResult) {
        throw new Error("Could not save Obsidian note.");
      }
      return reply.writeResult;
    },
    async openNote(vaultName: string, notePath: string) {
      await invokeObsidian({ kind: "open-note", vaultName, notePath });
    }
  };
}
