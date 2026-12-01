import { buildTaskLink } from "@shared/taskLink";
import { taskIdFromPath } from "@shared/taskIdentity";
import { isSameTaskSourceItem, serializeTaskDocument } from "@shared/tasks/taskSource";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";
import type { WorkspaceTaskBoard, WorkspaceTaskSummary } from "@shared/appTypes";
import { setTaskCompletion } from "@main/tasks/taskCompletion";
import type { NoraTaskInfo, NoraTaskOperations, NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraTaskStore, NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { shellProjectOf } from "./shellProject";

function taskInfo(task: WorkspaceTaskSummary, board: WorkspaceTaskBoard, projectId: string): NoraTaskInfo {
  const sectionId = board.taskPositions[task.path]?.sectionId ?? board.sections[0]?.id ?? "todo";
  const section = board.sections.find((entry) => entry.id === sectionId);
  return { link: buildTaskLink(projectId, taskIdFromPath(task.path)), id: taskIdFromPath(task.path), path: task.path, title: task.title, columnId: sectionId, column: section?.title ?? sectionId, completed: task.completed, source: task.source, dueDate: task.dueDate };
}

export function createTaskOperations(options: NoraToolOperationOptions): NoraTaskOperations {
  /** Task boards belong to project workspaces; Personal and unbound folders have none. */
  const target = (context: NoraToolContext): { store: NoraTaskStore; projectId: string } => {
    if (!options.tasks) throw new Error("The task board is unavailable here.");
    const project = shellProjectOf(options, context);
    if (!project) throw new Error("This thread's workspace has no task board. Task boards belong to project workspaces.");
    return { store: options.tasks, projectId: project.id };
  };
  const snapshot = async (context: NoraToolContext): Promise<{ tasks: WorkspaceTaskSummary[]; board: WorkspaceTaskBoard; store: NoraTaskStore; projectId: string }> => {
    const { store, projectId } = target(context);
    const [tasks, board] = await Promise.all([store.list(projectId), store.board(projectId)]);
    return { tasks, board, store, projectId };
  };
  const findTask = (tasks: WorkspaceTaskSummary[], id: string): WorkspaceTaskSummary => {
    const matches = tasks.filter((task) => taskIdFromPath(task.path) === id);
    if (matches.length !== 1) throw new Error(matches.length ? `Task id "${id}" is ambiguous. Rename the duplicate task files.` : `No task with id "${id}". Call list_tasks for the ids.`);
    return matches[0];
  };
  const transition = async (id: string, completed: boolean, context: NoraToolContext): Promise<NoraTaskInfo> => {
    const { tasks, board, store, projectId } = await snapshot(context);
    const task = findTask(tasks, id);
    const { path, board: saved } = await setTaskCompletion(store, projectId, task, board, completed);
    options.onTasksChanged?.(projectId);
    return taskInfo({ ...task, path, completed }, saved, projectId);
  };
  return {
    async read(id, context) {
      const { tasks, board, store, projectId } = await snapshot(context);
      const task = findTask(tasks, id);
      return { task: taskInfo(task, board, projectId), content: await store.read(projectId, task.path) };
    },
    start: (id, context) => transition(id, false, context),
    finish: (id, context) => transition(id, true, context),
    async list(context) {
      const { tasks, board, projectId } = await snapshot(context);
      const order = (path: string): number => board.taskPositions[path]?.order ?? Number.MAX_SAFE_INTEGER;
      const sections = board.sections.map((section) => section.id);
      return tasks.map((task) => taskInfo(task, board, projectId))
        .sort((a, b) => sections.indexOf(a.columnId) - sections.indexOf(b.columnId) || order(a.path) - order(b.path));
    },
    async create({ title, details, column, source, dueDate }, context) {
      const { store, projectId } = target(context);
      let targetSectionId: string | null = null;
      if (column?.trim()) {
        const board = await store.board(projectId);
        const wanted = column.trim().toLocaleLowerCase();
        const section = board.sections.find((entry) => entry.id.toLocaleLowerCase() === wanted || entry.title.toLocaleLowerCase() === wanted);
        if (!section) throw new Error(`No column "${column}". Columns: ${board.sections.map((entry) => entry.title).join(", ")}.`);
        targetSectionId = section.id;
      }
      const body = `# ${title}\n${details ? `\n${details}\n` : ""}`;
      const taskSource: TaskSource | null = source
        ? { system: source.system, externalId: source.externalId ?? null, url: source.url ?? null, connectorId: null, importSourceId: null }
        : null;
      if (taskSource?.externalId) {
        const duplicate = (await store.list(projectId)).find((task) => task.source && isSameTaskSourceItem(task.source, taskSource));
        if (duplicate) {
          throw new Error(`${taskSource.system} item ${taskSource.externalId} is already tracked by task "${duplicate.title}" (id ${taskIdFromPath(duplicate.path)}).`);
        }
      }
      const path = await store.create(projectId, title, serializeTaskDocument({ source: taskSource, dueDate: dueDate ?? null, body }));
      if (targetSectionId) {
        const board = await store.board(projectId);
        const last = Math.max(-1, ...Object.entries(board.taskPositions).filter(([key, position]) => key !== path && position.sectionId === targetSectionId).map(([, position]) => position.order));
        await store.saveBoard(projectId, { ...board, taskPositions: { ...board.taskPositions, [path]: { sectionId: targetSectionId, order: last + 1 } } });
      }
      options.onTasksChanged?.(projectId);
      const { tasks, board } = await snapshot(context);
      const task = tasks.find((entry) => entry.path === path);
      if (!task) throw new Error("The task was written but did not appear on the board. Refresh the task board.");
      return taskInfo(task, board, projectId);
    },
    async move(path, column, context) {
      const { tasks, board, store, projectId } = await snapshot(context);
      const task = tasks.find((entry) => entry.path === path);
      if (!task) throw new Error(`No task at "${path}". Call list_tasks for the paths.`);
      const wanted = column.trim().toLocaleLowerCase();
      const section = board.sections.find((entry) => entry.id.toLocaleLowerCase() === wanted || entry.title.toLocaleLowerCase() === wanted);
      if (!section) throw new Error(`No column "${column}". Columns: ${board.sections.map((entry) => entry.title).join(", ")}.`);
      const last = Math.max(-1, ...Object.entries(board.taskPositions).filter(([key, position]) => key !== path && position.sectionId === section.id).map(([, position]) => position.order));
      const saved = await store.saveBoard(projectId, { ...board, taskPositions: { ...board.taskPositions, [path]: { sectionId: section.id, order: last + 1 } } });
      options.onTasksChanged?.(projectId);
      return taskInfo(task, saved, projectId);
    }
  };
}
