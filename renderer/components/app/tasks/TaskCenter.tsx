import { availableConnectors } from "@shared/connectors/access";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useActiveTaskThreads } from "@/components/app/hooks/useActiveTaskThreads";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useWorkflowLaunch } from "@/components/app/hooks/useWorkflowLaunch";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceTaskSyncs } from "@/components/app/hooks/useWorkspaceTaskSyncs";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import { createTaskBoardSection, deleteTaskBoardSection, moveTaskToBoardSection, renameTaskBoardSection } from "@/components/app/logic/taskBoardUtils";
import { isWorkspaceTaskMarkdownPath, normalizeWorkspaceRelativePath } from "@/components/app/logic/workspaceNoraPaths";
import { TaskBoardPanel } from "@/components/app/panels/TaskBoardPanel";
import type { TaskBoardViewMode } from "@/components/app/types";
import type { TaskCenterTaskReference } from "@/components/app/types/component.types";
import type { WorkspaceSpecSummary, WorkspaceTaskBoard } from "@shared/appTypes";
import { createDefaultWorkspaceTaskBoard } from "@shared/appTypes";
import { isGitProject } from "@shared/projectVersionControl";
import { useEffect, useMemo, useRef, useState } from "react";

export function TaskCenter() {
  const snapshot = useCanonicalAppSnapshot();
  const { taskCenterProps, workspaceSessionPanelProps } = useAppMainCenterContent();
  const native = useNativeRuntimePorts();
  const connectors = useNoraConnectors();
  const { onOpenConnectorSettings } = useSessionCenterPorts();
  const { runTaskWorkflow } = useWorkflowLaunch();
  const { openTool, closeTool } = useWorkspaceNavigation();
  const {
    projectId,
    workspaceTasks,
    workspaceSpecs,
    workspaceTaskBoards,
    updateWorkspaceTaskBoard,
    onOpenTask,
    onCreateTask,
    onGenerateTasks,
    onToggleTaskComplete,
    onDeleteTask,
    onStartTaskThreads,
    onOpenTaskThread,
    generateTasksRequest,
    onClose
  } = taskCenterProps;
  const activeTaskThreads = useActiveTaskThreads();
  const [viewMode, setViewMode] = useState<TaskBoardViewMode>("hub");
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [selectedTaskKeys, setSelectedTaskKeys] = useState<string[]>([]);
  const [isStartingThreads, setIsStartingThreads] = useState(false);
  const startingThreadsRef = useRef(false);
  const effectiveProjectId = projectId ?? selectedWorkspaceId ?? snapshot?.project?.id ?? "";
  const { updateView } = useWorkspaceView(effectiveProjectId);
  const nativeWorkspace = useMemo(
    () => native.boot.workspaces.find((entry) => entry.shellProjectId === effectiveProjectId) ?? null,
    [effectiveProjectId, native.boot.workspaces]
  );
  const availableConnectorCount = useMemo(
    () =>
      nativeWorkspace
        ? availableConnectors(connectors.connectors ?? [], { workspaceId: nativeWorkspace.id, botId: null }).length
        : 0,
    [connectors.connectors, nativeWorkspace]
  );
  const taskSyncs = useWorkspaceTaskSyncs(effectiveProjectId || null);

  useEffect(() => {
    if (!snapshot) {
      return;
    }
    const validProjectIds = new Set([
      ...(snapshot.project ? [snapshot.project.id] : []),
      ...snapshot.workspaces.map((workspace) => workspace.project.id)
    ]);

    setSelectedWorkspaceId((current) => {
      if (current && validProjectIds.has(current)) {
        return current;
      }

      return snapshot.project?.id || snapshot.workspaces[0]?.project.id || null;
    });
  }, [snapshot]);

  useEffect(() => {
    if (!generateTasksRequest) {
      return;
    }

    setSelectedWorkspaceId(generateTasksRequest.projectId);
  }, [generateTasksRequest]);

  const workspaceEntries = !snapshot
    ? []
    : [
    ...(snapshot.project
      ? [{
          projectId: snapshot.project.id,
          projectName: snapshot.project.name,
          projectRootPath: snapshot.project.rootPath,
          isGitWorkspace: isGitProject(snapshot.project)
        }]
      : []),
    ...snapshot.workspaces
      .filter((workspace) => workspace.project.id !== snapshot.project?.id)
      .map((workspace) => ({
        projectId: workspace.project.id,
        projectName: workspace.project.name,
        projectRootPath: workspace.project.rootPath,
        isGitWorkspace: isGitProject(workspace.project)
      }))
  ].filter((workspace) => !projectId || workspace.projectId === projectId).map((workspace) => ({
    ...workspace,
    tasks: workspaceTasks[workspace.projectId]?.tasks ?? [],
    specs: workspaceSpecs[workspace.projectId]?.specs ?? [] as WorkspaceSpecSummary[],
    board: workspaceTaskBoards[workspace.projectId]?.board ?? createDefaultWorkspaceTaskBoard(),
    isTasksLoading: workspaceTasks[workspace.projectId]?.isLoading ?? false,
    tasksErrorMessage: workspaceTasks[workspace.projectId]?.errorMessage ?? null,
    isBoardLoading: workspaceTaskBoards[workspace.projectId]?.isLoading ?? false,
    boardErrorMessage: workspaceTaskBoards[workspace.projectId]?.errorMessage ?? null
  }));

  const allOpenTaskReferences = workspaceEntries.flatMap((workspace) =>
    workspace.tasks
      .filter((task) => !task.completed)
      .map((task) => ({
        projectId: workspace.projectId,
        projectName: workspace.projectName,
        projectRootPath: workspace.projectRootPath,
        path: task.path,
        title: task.title
      } satisfies TaskCenterTaskReference))
  );

  useEffect(() => {
    const validKeys = new Set(allOpenTaskReferences.map((task) => `${task.projectId}:${task.path}`));
    setSelectedTaskKeys((current) => current.filter((key) => validKeys.has(key)));
  }, [allOpenTaskReferences.map((task) => `${task.projectId}:${task.path}`).join("\n")]);

  const updateWorkspaceBoard = async (
    projectId: string,
    updater: (currentBoard: WorkspaceTaskBoard) => WorkspaceTaskBoard
  ): Promise<void> => {
    try {
      await updateWorkspaceTaskBoard(projectId, updater);
    } catch {
      // The hook stores the error state for the affected workspace board.
    }
  };

  const selectedTasks = selectedTaskKeys
    .map((key) => allOpenTaskReferences.find((task) => `${task.projectId}:${task.path}` === key) || null)
    .filter((task): task is TaskCenterTaskReference => task !== null);

  const startTasks = async (tasks: TaskCenterTaskReference[]): Promise<void> => {
    if (!tasks.length || startingThreadsRef.current) return;
    startingThreadsRef.current = true;
    setIsStartingThreads(true);
    try {
      await onStartTaskThreads(tasks);
      const startedKeys = new Set(tasks.map((task) => `${task.projectId}:${task.path}`));
      setSelectedTaskKeys((current) => current.filter((key) => !startedKeys.has(key)));
    } finally {
      startingThreadsRef.current = false;
      setIsStartingThreads(false);
    }
  };

  const openTaskTabs = useMemo(() => {
    if (!effectiveProjectId) return [];
    const tasks = workspaceTasks[effectiveProjectId]?.tasks ?? [];
    const titleByPath = new Map(
      tasks.map((task) => [normalizeWorkspaceRelativePath(task.path), task.title.trim()])
    );
    return (workspaceSessionPanelProps.fileEditorState?.tabs ?? [])
      .filter((tab) => tab.projectId === effectiveProjectId && isWorkspaceTaskMarkdownPath(tab.path))
      .map((tab) => ({
        path: tab.path,
        title: titleByPath.get(normalizeWorkspaceRelativePath(tab.path)) || getFileEditorLeafName(tab.path)
      }));
  }, [effectiveProjectId, workspaceSessionPanelProps.fileEditorState?.tabs, workspaceTasks]);

  if (!snapshot) {
    return null;
  }

  return (
    <TaskBoardPanel
      workspaces={workspaceEntries}
      activeWorkspaceId={projectId ?? selectedWorkspaceId}
      viewMode={viewMode}
      openTaskTabs={openTaskTabs}
      selectedTaskKeys={selectedTaskKeys}
      isStartingThreads={isStartingThreads}
      onViewModeChange={setViewMode}
      onSelectWorkspace={setSelectedWorkspaceId}
      onToggleTaskSelection={(projectId, taskPath) =>
        setSelectedTaskKeys((current) => {
          const key = `${projectId}:${taskPath}`;
          return current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key];
        })
      }
      onClearTaskSelection={() => setSelectedTaskKeys([])}
      onStartSelectedThreads={() => startTasks(selectedTasks)}
      onStartTask={(projectId, taskPath) => {
        const task = allOpenTaskReferences.find((entry) => entry.projectId === projectId && entry.path === taskPath);
        return startTasks(task ? [task] : []);
      }}
      onRunTaskWorkflow={runTaskWorkflow}
      onOpenWorkflows={(id) => openTool(id, "workflows")}
      onOpenDocuments={(id) => openTool(id, "documents")}
      onOpenIssues={(id) => openTool(id, "issues")}
      onOpenConnectorSettings={onOpenConnectorSettings}
      availableConnectorCount={availableConnectorCount}
      taskSyncs={taskSyncs}
      onLaunchTaskImport={async (payload) => {
        const opened = await native.launch({
          source: {
            kind: "task-import",
            projectId: payload.projectId,
            connectorIds: payload.connectorIds
          },
          projectId: payload.projectId,
          text: payload.prompt,
          submit: true,
          ...(payload.provider ? { provider: payload.provider } : {})
        });
        if (!opened) {
          throw new Error(native.store.snapshot().error ?? "The task import thread could not be started.");
        }
        closeTool();
      }}
      onOpenTask={onOpenTask}
      onFocusTaskTab={(taskPath) => {
        updateView({ taskPath });
        workspaceSessionPanelProps.onFocusFileEditorTab(taskPath);
      }}
      activeTaskThreads={activeTaskThreads}
      onOpenTaskThread={onOpenTaskThread}
      onCreateTask={onCreateTask}
      onGenerateTasks={onGenerateTasks}
      onToggleTaskComplete={onToggleTaskComplete}
      onDeleteTask={onDeleteTask}
      generateTasksRequest={generateTasksRequest}
      onMoveTask={(projectId, taskPath, sectionId) =>
        updateWorkspaceBoard(projectId, (currentBoard) => moveTaskToBoardSection(currentBoard, taskPath, sectionId))
      }
      onCreateSection={(projectId, title) =>
        updateWorkspaceBoard(projectId, (currentBoard) => createTaskBoardSection(currentBoard, title))
      }
      onRenameSection={(projectId, sectionId, title) =>
        updateWorkspaceBoard(projectId, (currentBoard) => renameTaskBoardSection(currentBoard, sectionId, title))
      }
      onDeleteSection={(projectId, sectionId) =>
        updateWorkspaceBoard(projectId, (currentBoard) => deleteTaskBoardSection(currentBoard, sectionId))
      }
      showCloseButton={!projectId}
      onClose={onClose}
    />
  );
}
