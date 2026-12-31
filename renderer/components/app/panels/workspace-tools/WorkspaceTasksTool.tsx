import { useEffect, useMemo, useRef, useState } from "react";
import { deriveTaskTitle } from "@shared/taskDraft";
import { parseTaskDocument } from "@shared/tasks/taskSource";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { useActiveTaskThreads } from "@/components/app/hooks/useActiveTaskThreads";
import { useStartTask } from "@/components/app/hooks/useStartTask";
import { useWorkflowLaunch } from "@/components/app/hooks/useWorkflowLaunch";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { resolveTaskCompletionTogglePath } from "@/components/app/logic/appUtils";
import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { taskThreadKey } from "@/components/app/logic/taskThreads";
import { isWorkspaceTaskMarkdownPath, normalizeWorkspaceRelativePath } from "@/components/app/logic/workspaceNoraPaths";
import { FileEditorPanel } from "@/components/app/panels/FileEditorPanel";
import { TaskCenter } from "@/components/app/tasks/TaskCenter";
import { TaskDetailHeader } from "@/components/app/tasks/TaskDetailHeader";
import type { TaskWorkflowActions } from "@/components/app/types/taskCenter.types";
import type { WorkspaceSurfaceProps } from "@/components/app/types/workspaceToolSurfaces.types";

/** Renders either the focused workspace task tab or the workspace task board/list inside Tasks mode. */
export function WorkspaceTasksTool({ workspace, active }: WorkspaceSurfaceProps) {
  const projectId = workspace.project.id;
  const { taskCenterProps } = useAppMainCenterContent();
  const { fileEditorState } = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const activeTaskThreads = useActiveTaskThreads();
  const { startingTaskPath, startTask } = useStartTask(projectId);
  const { runTaskWorkflow } = useWorkflowLaunch();
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);
  const [actionError, setActionError] = useState<string | null>(null);
  const previousPath = useRef(fileEditorState?.activePath);

  const taskTabs = (fileEditorState?.tabs ?? []).filter(
    (tab) => tab.projectId === projectId && isWorkspaceTaskMarkdownPath(tab.path)
  );
  const current = taskTabs.find((tab) => tab.path === fileEditorState?.activePath);
  const selected = view.taskPath ? taskTabs.find((tab) => tab.path === view.taskPath) ?? null : null;

  const selectTaskPath = (path: string): void => {
    updateView({ taskPath: path });
    actions.onFocusFileEditorTab(path);
  };

  useEffect(() => {
    const changed = previousPath.current !== fileEditorState?.activePath;
    previousPath.current = fileEditorState?.activePath;
    if (active && changed && current && current.path !== view.taskPath) {
      updateView({ taskPath: current.path });
    }
  }, [active, current?.path, fileEditorState?.activePath, updateView, view.taskPath]);

  useEffect(() => {
    setActionError(null);
  }, [selected?.path]);

  const taskDocument = useMemo(
    () => parseTaskDocument(selected?.content ?? ""),
    [selected?.content]
  );

  if (!selected) {
    return <TaskCenter />;
  }

  const normalizedPath = normalizeWorkspaceRelativePath(selected.path);
  const taskSummary = (taskCenterProps.workspaceTasks[projectId]?.tasks ?? []).find(
    (task) => normalizeWorkspaceRelativePath(task.path) === normalizedPath
  ) ?? null;
  const completed = taskSummary?.completed ?? normalizedPath.startsWith(".nora/tasks/completed/");
  const fallbackTitle = taskSummary?.title ?? getFileEditorLeafName(selected.path);
  const title = selected.isLoading ? fallbackTitle : deriveTaskTitle(selected.content, fallbackTitle);
  const dueDate = selected.isLoading ? (taskSummary?.dueDate ?? null) : taskDocument.dueDate;
  const source = selected.isLoading ? (taskSummary?.source ?? null) : taskDocument.source;
  const activeThread = activeTaskThreads.get(taskThreadKey(projectId, selected.path)) ?? null;
  const isDirty = selected.kind === "text" && selected.isReadOnly !== true && selected.content !== selected.savedContent;
  const isStarting = startingTaskPath === selected.path;
  const workflowActions: TaskWorkflowActions | null = completed
    ? null
    : {
        projectId,
        onRun: (definitionId) => runTaskWorkflow(projectId, definitionId, { path: selected.path, title }),
        onOpenWorkflows: () => openTool(projectId, "workflows")
      };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <TaskDetailHeader
        title={title}
        completed={completed}
        dueDate={dueDate}
        source={source}
        activeThread={activeThread}
        isLoading={selected.isLoading}
        isSaving={selected.isSaving}
        isDirty={isDirty}
        isStarting={isStarting}
        errorMessage={actionError}
        workflowActions={workflowActions}
        onBack={() => updateView({ taskPath: null })}
        onToggleComplete={() => {
          const nextPath = resolveTaskCompletionTogglePath(selected.path, completed);
          setActionError(null);
          void taskCenterProps
            .onToggleTaskComplete(projectId, selected.path, nextPath)
            .then(() => {
              if (view.taskPath === selected.path) {
                updateView({ taskPath: nextPath });
              }
            })
            .catch((cause: unknown) => setActionError(readIpcErrorMessage(cause, "Task could not be updated.")));
        }}
        onStart={() => {
          setActionError(null);
          void startTask({ path: selected.path, title }).catch((cause: unknown) =>
            setActionError(readIpcErrorMessage(cause, "Task could not be started."))
          );
        }}
        onOpenThread={taskCenterProps.onOpenTaskThread}
        onSave={() => actions.onSaveFileEditorTab(selected.path)}
        onRevert={() => actions.onRevertFileEditorTab(selected.path)}
      />
      <div className="min-h-0 flex-1">
        <FileEditorPanel
          tabs={taskTabs}
          activePath={selected.path}
          defaultMarkdownView="preview"
          title="Task"
          showTabStrip={false}
          onSelectTab={selectTaskPath}
          onChange={(content) => actions.onChangeFileEditorTabContent(selected.path, content)}
          onSave={() => actions.onSaveFileEditorTab(selected.path)}
          onRevert={() => actions.onRevertFileEditorTab(selected.path)}
          onClose={() => {
            const index = taskTabs.findIndex((tab) => tab.path === selected.path);
            const neighbor = taskTabs[index + 1] ?? taskTabs[index - 1] ?? null;
            actions.onCloseFileEditorTab(selected.path);
            if (neighbor) {
              selectTaskPath(neighbor.path);
            } else {
              updateView({ taskPath: null });
            }
          }}
          onCloseTab={actions.onCloseFileEditorTab}
          onOpenFileEditor={async (path, options) => {
            await actions.onOpenFileEditor(path, options);
            if (isWorkspaceTaskMarkdownPath(path)) {
              selectTaskPath(path);
            }
          }}
        />
      </div>
    </div>
  );
}
