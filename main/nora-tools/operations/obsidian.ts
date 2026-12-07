import type { NoraObsidianOperations, NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import type {
  ObsidianAppendNoteInput,
  ObsidianListNotesInput,
  ObsidianReadNoteInput,
  ObsidianSearchInput,
  ObsidianVaultService,
  ObsidianWriteNoteInput
} from "@main/types/obsidian/obsidian.types";

function requireObsidian(service: ObsidianVaultService | undefined): ObsidianVaultService {
  if (!service) {
    throw new Error("Obsidian integration is unavailable in this environment.");
  }
  return service;
}

export function createObsidianOperations(options: NoraToolOperationOptions): NoraObsidianOperations {
  return {
    isEnabled() {
      return options.obsidian?.isEnabled() === true;
    },

    listVaults(context: NoraToolContext) {
      const service = requireObsidian(options.obsidian);
      return {
        vaults: service.listVaults(),
        workspaceTarget: service.resolveWorkspaceTarget(context.conversation.workspace.projectId)
      };
    },

    listNotes(input: ObsidianListNotesInput, context: NoraToolContext) {
      return requireObsidian(options.obsidian).listNotes(input, context.conversation.workspace.projectId);
    },

    searchNotes(input: ObsidianSearchInput, context: NoraToolContext) {
      return requireObsidian(options.obsidian).searchNotes(input, context.conversation.workspace.projectId);
    },

    readNote(input: ObsidianReadNoteInput, context: NoraToolContext) {
      return requireObsidian(options.obsidian).readNote(input, context.conversation.workspace.projectId);
    },

    writeNote(input: ObsidianWriteNoteInput, context: NoraToolContext) {
      if (context.conversation.workspace.access === "read") {
        throw new Error("Writing to Obsidian notes is unavailable in read-only threads.");
      }
      return requireObsidian(options.obsidian).writeNote(input, context.conversation.workspace.projectId);
    },

    appendNote(input: ObsidianAppendNoteInput, context: NoraToolContext) {
      if (context.conversation.workspace.access === "read") {
        throw new Error("Appending to Obsidian notes is unavailable in read-only threads.");
      }
      return requireObsidian(options.obsidian).appendNote(input, context.conversation.workspace.projectId);
    }
  };
}
