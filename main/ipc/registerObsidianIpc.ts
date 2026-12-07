import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  obsidianGatewayChannel,
  obsidianGatewayReplySchema,
  obsidianGatewayRequestSchema
} from "@shared/obsidian/contracts";
import { buildObsidianUri, normalizeVaultRelativePath } from "@shared/obsidian/settings";
import type { ObsidianIpcDeps } from "@main/types/obsidian/obsidian.types";

/**
 * Handles Obsidian vault auto-discovery, manual vault folder picking, vault folder/note listing
 * (for workspace binding pickers), and deep-linking notes in Obsidian.
 */
export function registerObsidianIpc(deps: ObsidianIpcDeps): () => void {
  deps.ipc.handle(obsidianGatewayChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) {
      return { ok: false, message: "This window cannot manage Obsidian vault settings." };
    }
    const parsed = obsidianGatewayRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "This Obsidian request is not valid." };
    }
    try {
      const request = parsed.data;
      if (request.kind === "discover-vaults") {
        const vaults = await deps.service.discoverLocalVaults();
        return obsidianGatewayReplySchema.parse({ ok: true, vaults });
      }
      if (request.kind === "pick-vault-folder") {
        const folderPath = await deps.pickFolder();
        if (!folderPath) {
          return obsidianGatewayReplySchema.parse({ ok: true, pickedVault: null });
        }
        return obsidianGatewayReplySchema.parse({
          ok: true,
          pickedVault: {
            id: randomUUID(),
            name: path.basename(folderPath) || "Vault",
            path: folderPath
          }
        });
      }
      if (request.kind === "list-vault-structure") {
        const structure = await deps.service.listVaultStructure(request.vaultId);
        return obsidianGatewayReplySchema.parse({
          ok: true,
          folders: structure.folders,
          notes: structure.notes
        });
      }
      if (request.kind === "create-folder") {
        const createdFolder = await deps.service.createFolder(request.vaultId, request.folderPath);
        return obsidianGatewayReplySchema.parse({
          ok: true,
          createdFolder
        });
      }
      if (request.kind === "list-notes") {
        const noteList = await deps.service.listNotes(
          {
            ...(request.folder !== undefined ? { folder: request.folder } : {}),
            ...(request.limit !== undefined ? { limit: request.limit } : {})
          },
          request.projectId
        );
        return obsidianGatewayReplySchema.parse({ ok: true, noteList });
      }
      if (request.kind === "read-note") {
        const noteDetail = await deps.service.readNote({ path: request.notePath }, request.projectId);
        return obsidianGatewayReplySchema.parse({ ok: true, noteDetail });
      }
      if (request.kind === "write-note") {
        const writeResult = await deps.service.writeNote(
          {
            path: request.notePath,
            content: request.content,
            ...(request.overwrite !== undefined ? { overwrite: request.overwrite } : {})
          },
          request.projectId
        );
        return obsidianGatewayReplySchema.parse({ ok: true, writeResult });
      }
      const normalizedNote = normalizeVaultRelativePath(request.notePath);
      if (!normalizedNote) {
        return { ok: false, message: "Invalid Obsidian note path." };
      }
      await deps.openExternal(buildObsidianUri(request.vaultName, normalizedNote));
      return obsidianGatewayReplySchema.parse({ ok: true });
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error && error.message ? error.message : "The Obsidian request could not be completed."
      };
    }
  });
  return () => {
    deps.ipc.removeHandler(obsidianGatewayChannel);
  };
}
