import type { SidebarHoverPreviewTarget } from "@/components/app/types/sidebarNavigation.types";
import type { WorkspaceSidebarView } from "@/components/app/types/workspaceNavigation.types";

/** Short intent delay before opening a rail hover preview when none is visible yet. */
export const SIDEBAR_HOVER_PREVIEW_OPEN_DELAY_MS = 120;

/** Grace period after the pointer leaves the rail and preview panel before sliding shut. */
export const SIDEBAR_HOVER_PREVIEW_CLOSE_DELAY_MS = 200;

/** Transition duration for the hover-previewed sidebar scramble-out before unmount. */
export const SIDEBAR_HOVER_PREVIEW_TRANSITION_MS = 260;

export function isSameSidebarHoverPreview(
  a: SidebarHoverPreviewTarget | null,
  b: SidebarHoverPreviewTarget | null
): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "sidebar-mode" && b.kind === "sidebar-mode") {
    return a.mode === b.mode;
  }
  if (a.kind === "workspace-tool" && b.kind === "workspace-tool") {
    return a.projectId === b.projectId && a.tool === b.tool;
  }
  return false;
}

export function resolveSidebarHoverPreviewView(
  preview: SidebarHoverPreviewTarget | null,
  activeProjectId: string | null
): WorkspaceSidebarView | null {
  if (!preview) return null;
  if (preview.kind === "sidebar-mode") return preview.mode;
  return activeProjectId && preview.projectId === activeProjectId ? preview.tool : null;
}

export function isHoverPreviewMatchingActiveView(
  preview: SidebarHoverPreviewTarget,
  activeView: WorkspaceSidebarView,
  activeProjectId: string | null
): boolean {
  const previewView = resolveSidebarHoverPreviewView(preview, activeProjectId);
  return previewView !== null && previewView === activeView;
}
