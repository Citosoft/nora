import { useEffect, useRef } from "react";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import { FileEditorPanel } from "@/components/app/panels/FileEditorPanel";
import { TaskCenter } from "@/components/app/tasks/TaskCenter";
import type { WorkspaceSurfaceProps } from "@/components/app/types/workspaceToolSurfaces.types";

/** Renders either the focused workspace task tab or the workspace task board/list inside Tasks mode. */
export function WorkspaceTasksTool({ workspace, active }: WorkspaceSurfaceProps) {
  const projectId = workspace.project.id;
  const { fileEditorState } = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const { view, updateView } = useWorkspaceView(projectId);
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

  if (!selected) {
    return <TaskCenter />;
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <FileEditorPanel
        tabs={taskTabs}
        activePath={selected.path}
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
  );
}
