import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

/**
 * Every computer has a Personal workspace, but only this one's is offered. Another computer's is a place for its chats
 * and threads to run until it has a workspace of its own, so views never list it and name it after the computer.
 */
export function listedWorkspaces(workspaces: readonly NativeWorkspace[]): NativeWorkspace[] {
  return workspaces.filter(({ kind }) => kind !== "personal");
}

/** The workspaces on another computer where work can start: its listed ones, or whatever it has while there are none. */
export function startingWorkspaces(workspaces: readonly NativeWorkspace[]): readonly NativeWorkspace[] {
  const listed = listedWorkspaces(workspaces);
  return listed.length ? listed : workspaces;
}

/** Where another computer opens and starts new things: the workspace last on screen there, else its first. */
export function startingWorkspaceId(workspaces: readonly NativeWorkspace[], lastId: string | null): string | null {
  const available = startingWorkspaces(workspaces);
  return (available.find(({ id }) => id === lastId) ?? available[0])?.id ?? null;
}

/** Another computer's data with its Personal workspace named after it, so it is not mistaken for this computer's. */
export function namePersonalAfterComputer(boot: NativeBoot, computerName: string): NativeBoot {
  return { ...boot, workspaces: boot.workspaces.map((entry) => entry.kind === "personal" ? { ...entry, name: computerName } : entry) };
}
