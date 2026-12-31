import type { BotMemoryEntry } from "@shared/types/bots/bots.types";

/** One note as every model sees it, with the id and scope that remember and forget act on. */
export function noteLine(note: Pick<BotMemoryEntry, "id" | "text" | "workspaceId">): string {
  return `- [${note.id}] ${note.text}${note.workspaceId ? " (this workspace)" : " (global)"}`;
}
