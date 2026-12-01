import { TASK_BOARD_DONE_SECTION_ID, TASK_BOARD_IN_PROGRESS_SECTION_ID } from "@shared/appTypes";
import type { WorkspaceTaskBoard, WorkspaceTaskSummary } from "@shared/appTypes";
import type { NoraTaskStore } from "@main/types/nora-tools/operations.types";

/**
 * Marks a task complete (moved under `.nora/tasks/completed/`, into the Done column) or incomplete (back out, into
 * In progress). Returns the task's new path and the saved board.
 */
export async function setTaskCompletion(
  store: NoraTaskStore,
  projectId: string,
  task: WorkspaceTaskSummary,
  board: WorkspaceTaskBoard,
  completed: boolean
): Promise<{ path: string; board: WorkspaceTaskBoard }> {
  const sectionId = completed ? TASK_BOARD_DONE_SECTION_ID : TASK_BOARD_IN_PROGRESS_SECTION_ID;
  if (!board.sections.some((section) => section.id === sectionId)) {
    throw new Error(`The task board has no "${sectionId}" column. Restore that column before changing task status.`);
  }
  const relative = task.path.slice(".nora/tasks/".length).replace(/^completed\//, "");
  const path = `.nora/tasks/${completed ? "completed/" : ""}${relative}`;
  const last = Math.max(-1, ...Object.entries(board.taskPositions).filter(([key, position]) => key !== task.path && position.sectionId === sectionId).map(([, position]) => position.order));
  const taskPositions = { ...board.taskPositions };
  const previousPosition = taskPositions[task.path];
  delete taskPositions[task.path];
  taskPositions[path] = previousPosition?.sectionId === sectionId ? previousPosition : { sectionId, order: last + 1 };
  // Capture board metadata before moving: the workspace store may prune the old path during the move.
  if (path !== task.path) await store.move(projectId, task.path, path);
  return { path, board: await store.saveBoard(projectId, { ...board, taskPositions }) };
}
