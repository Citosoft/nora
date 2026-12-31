import type { BotMemoryScope, BotMemoryScopeOption } from "@/components/app/types/botMemory.types";
import type { BotMemoryEntry } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

/** Shell project IDs and native memory workspace IDs are different identities. */
export function resolveMemoryWorkspace(workspaces: readonly NativeWorkspace[], projectId: string | null, focusedWorkspaceId: string | null): NativeWorkspace | null {
  return workspaces.find((workspace) => workspace.id === (projectId ?? focusedWorkspaceId)) ?? null;
}

export function notesForMemoryScope(notes: readonly BotMemoryEntry[], scope: BotMemoryScope): readonly BotMemoryEntry[] {
  return scope.kind === "all" ? notes : notes.filter((note) => note.workspaceId === null || note.workspaceId === scope.workspace.id);
}

/** Scope choices for editing a note, preserving a removed workspace if the note currently belongs to one. */
export function memoryScopeOptionsForNote(scope: BotMemoryScope, noteWorkspaceId: string | null): BotMemoryScopeOption[] {
  const workspaces = scope.kind === "workspace" ? [scope.workspace] : scope.workspaces;
  const options: BotMemoryScopeOption[] = [
    { value: "", label: "Everywhere" },
    ...workspaces.map((workspace) => ({ value: workspace.id, label: `Only in ${workspace.name}` }))
  ];
  if (noteWorkspaceId && !options.some((option) => option.value === noteWorkspaceId)) {
    options.push({ value: noteWorkspaceId, label: "A removed workspace" });
  }
  return options;
}
