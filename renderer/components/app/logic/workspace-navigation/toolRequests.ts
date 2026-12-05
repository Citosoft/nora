import type { WorkspaceToolId, WorkspaceToolRequest } from "@/components/app/types/workspaceNavigation.types";

/**
 * Asks the workspace navigation to show a tool from outside the navigation layer (file opens, browser
 * launches, forge viewers). Each request gets a fresh revision so repeating the same request still applies.
 */
export function nextWorkspaceToolRequest(
  previous: WorkspaceToolRequest | null,
  projectId: string,
  tool: WorkspaceToolId
): WorkspaceToolRequest {
  return { projectId, tool, revision: (previous?.revision ?? 0) + 1 };
}
