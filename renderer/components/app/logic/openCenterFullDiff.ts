import type { CenterDiffOpenDeps } from "@/components/app/types/centerDiff.types";

/** Shows the full diff viewer in Files mode in place of the task board or editor. */
export function openCenterFullDiff(d: CenterDiffOpenDeps): void {
  d.setTaskEditorState(null);
  d.setIsTaskBoardOpen(false);
  d.setIsCenterFullDiffExpanded(true);
  d.setIsCenterDiffExpanded(true);
  d.setActiveWorkspaceContentTab("diff");
  d.revealFiles();
}

/** Shows the selected change's single-file diff in Files mode. */
export function openCenterChangeDiff(d: CenterDiffOpenDeps): void {
  d.setTaskEditorState(null);
  d.setIsTaskBoardOpen(false);
  d.setIsCenterFullDiffExpanded(false);
  d.setIsCenterDiffExpanded(true);
  d.setActiveWorkspaceContentTab("diff");
  d.revealFiles();
}
