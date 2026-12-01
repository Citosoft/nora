import { useEffect, useMemo, useState } from "react";
import {
  CircleDot,
  Columns3,
  FileText,
  FolderKanban,
  ListTodo,
  LoaderCircle,
  Plug,
  Plus,
  Repeat2,
  Search,
  Sparkles
} from "lucide-react";
import { GenerateTasksDialog } from "@/components/app/dialogs/GenerateTasksDialog";
import { ImportTasksDialog } from "@/components/app/dialogs/ImportTasksDialog";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { resolveTaskCompletionTogglePath } from "@/components/app/logic/appUtils";
import { filterTasks } from "@/components/app/logic/filterTasks";
import { ALL_TASK_SOURCES, resolveTaskSourceFilter, summarizeTaskSourceSystems } from "@/components/app/logic/tasks/taskSources";
import { TaskSourceFilterSelect } from "@/components/app/tasks/TaskSourceFilterSelect";
import type { TaskSourceFilter } from "@/components/app/types/tasks/taskSource.types";
import { buildWorkspaceTaskSectionGroups, getTaskBoardSections } from "@/components/app/logic/taskBoardUtils";
import { buildTaskHubModel, buildTaskHubStats } from "@/components/app/logic/tasks/taskHub";
import { taskThreadKey } from "@/components/app/logic/taskThreads";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import { WorkspaceHubBreakdownCard } from "@/components/app/panels/workspace-hub/WorkspaceHubBreakdownCard";
import { WorkspaceHubShortcuts } from "@/components/app/panels/workspace-hub/WorkspaceHubShortcuts";
import { WorkspaceHubStatGrid } from "@/components/app/panels/workspace-hub/WorkspaceHubStatGrid";
import { TaskBoardColumn } from "@/components/app/tasks/TaskBoardColumn";
import { TaskCenterHeader } from "@/components/app/tasks/TaskCenterHeader";
import { TaskHubSection } from "@/components/app/tasks/TaskHubSection";
import { TaskHubSpecsCard } from "@/components/app/tasks/TaskHubSpecsCard";
import { TaskHubSyncsCard } from "@/components/app/tasks/TaskHubSyncsCard";
import { TaskItem } from "@/components/app/tasks/TaskItem";
import { TaskSelectionBar } from "@/components/app/tasks/TaskSelectionBar";
import type { DraggedTask, TaskBoardPanelProps } from "@/components/app/types/component.types";
import type { TaskStatusFilter, TaskWorkflowActions } from "@/components/app/types/taskCenter.types";
import type { WorkspaceHubShortcutItem } from "@/components/app/types/workspace-hub/hub.types";
import type { WorkspaceTaskSummary } from "@shared/appTypes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export function TaskBoardPanel(props: TaskBoardPanelProps) {
  const {
    workspaces,
    activeWorkspaceId,
    viewMode,
    openTaskTabs,
    selectedTaskKeys,
    isStartingThreads,
    onViewModeChange,
    onSelectWorkspace,
    onToggleTaskSelection,
    onOpenTask,
    onFocusTaskTab,
    activeTaskThreads,
    onOpenTaskThread,
    onStartTask,
    onRunTaskWorkflow,
    onOpenWorkflows,
    onOpenDocuments,
    onOpenIssues,
    onOpenConnectorSettings,
    onLaunchTaskImport,
    availableConnectorCount,
    taskSyncs,
    onCreateTask,
    onGenerateTasks,
    onToggleTaskComplete,
    onDeleteTask,
    onMoveTask,
    onCreateSection,
    onRenameSection,
    onDeleteSection,
    generateTasksRequest,
    showCloseButton,
    onClose
  } = props;

  const nowMs = useThreadTime();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TaskStatusFilter>("open");
  const [sourceFilter, setSourceFilter] = useState<TaskSourceFilter>(ALL_TASK_SOURCES);
  const [draggedTask, setDraggedTask] = useState<DraggedTask>(null);
  const [sectionDraft, setSectionDraft] = useState("");
  const [isGenerateTasksDialogOpen, setIsGenerateTasksDialogOpen] = useState(false);
  const [isImportTasksDialogOpen, setIsImportTasksDialogOpen] = useState(false);
  const [generateSpecPath, setGenerateSpecPath] = useState<string | null>(null);

  const activeWorkspace =
    workspaces.find((workspace) => workspace.projectId === activeWorkspaceId) ?? workspaces[0] ?? null;
  const activeWorkspaceSections = activeWorkspace ? getTaskBoardSections(activeWorkspace.board) : [];
  const sourceSystems = useMemo(() => summarizeTaskSourceSystems(activeWorkspace?.tasks ?? []), [activeWorkspace?.tasks]);
  const activeSourceFilter = resolveTaskSourceFilter(sourceFilter, sourceSystems);
  const visibleBoardTasks = filterTasks(activeWorkspace?.tasks ?? [], query, status, activeSourceFilter);
  const boardGroups = activeWorkspace ? buildWorkspaceTaskSectionGroups(visibleBoardTasks, activeWorkspace.board) : [];
  const isLoading = activeWorkspace?.isTasksLoading || activeWorkspace?.isBoardLoading;
  const error = activeWorkspace?.tasksErrorMessage || activeWorkspace?.boardErrorMessage;

  const hubModel = useMemo(
    () =>
      activeWorkspace
        ? buildTaskHubModel({
            projectId: activeWorkspace.projectId,
            tasks: activeWorkspace.tasks,
            board: activeWorkspace.board,
            activeTaskThreads,
            nowMs
          })
        : null,
    [activeTaskThreads, activeWorkspace, nowMs]
  );

  const stats = useMemo(() => (hubModel ? buildTaskHubStats(hubModel) : []), [hubModel]);

  const selectedPaths = useMemo(() => {
    if (!activeWorkspace) return new Set<string>();
    const prefix = `${activeWorkspace.projectId}:`;
    return new Set(
      selectedTaskKeys
        .filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length))
    );
  }, [activeWorkspace, selectedTaskKeys]);

  useEffect(() => {
    setSectionDraft("");
    setDraggedTask(null);
  }, [activeWorkspace?.projectId]);

  useEffect(() => {
    if (generateTasksRequest) {
      setGenerateSpecPath(generateTasksRequest.specPath);
      setIsGenerateTasksDialogOpen(true);
    }
  }, [generateTasksRequest]);

  const openGenerateDialog = (specPath: string | null = null): void => {
    setGenerateSpecPath(specPath);
    setIsGenerateTasksDialogOpen(true);
  };

  const workflowActionsFor = (projectId: string, task: WorkspaceTaskSummary): TaskWorkflowActions | null =>
    task.completed
      ? null
      : {
          projectId,
          onRun: (definitionId) => onRunTaskWorkflow(projectId, definitionId, { path: task.path, title: task.title }),
          onOpenWorkflows: () => onOpenWorkflows(projectId)
        };

  const submitNewSection = (): void => {
    if (!activeWorkspace || !sectionDraft.trim()) return;
    void onCreateSection(activeWorkspace.projectId, sectionDraft.trim());
    setSectionDraft("");
  };

  const shortcuts: WorkspaceHubShortcutItem[] = activeWorkspace
    ? [
        {
          id: "import-connectors",
          label: "Import from connectors",
          hint: "Ask Nora to import tasks from connected tools and optionally automate sync",
          count: availableConnectorCount > 0 ? availableConnectorCount : undefined,
          icon: <Plug className="size-3.5" aria-hidden="true" />,
          onSelect: () => setIsImportTasksDialogOpen(true)
        },
        {
          id: "board-view",
          label: "Kanban board",
          hint: "Organize tasks across sections by drag and drop",
          count: hubModel?.stats.openCount ?? 0,
          icon: <Columns3 className="size-3.5" aria-hidden="true" />,
          onSelect: () => onViewModeChange("board")
        },
        {
          id: "generate-tasks",
          label: "Generate from brief",
          hint: "Plan workspace tasks with AI from a prompt or spec",
          icon: <Sparkles className="size-3.5" aria-hidden="true" />,
          onSelect: () => openGenerateDialog(null)
        },
        {
          id: "open-documents",
          label: "Specs & notes",
          hint: "Open workspace documents",
          count: activeWorkspace.specs.length > 0 ? activeWorkspace.specs.length : undefined,
          icon: <FileText className="size-3.5" aria-hidden="true" />,
          onSelect: () => onOpenDocuments(activeWorkspace.projectId)
        },
        {
          id: "open-workflows",
          label: "Workflows",
          hint: "Run automated agent loops on tasks",
          icon: <Repeat2 className="size-3.5" aria-hidden="true" />,
          onSelect: () => onOpenWorkflows(activeWorkspace.projectId)
        },
        ...(activeWorkspace.isGitWorkspace
          ? [
              {
                id: "open-issues",
                label: "Issues",
                hint: "Browse repository issues to break into tasks",
                icon: <CircleDot className="size-3.5" aria-hidden="true" />,
                onSelect: () => onOpenIssues(activeWorkspace.projectId)
              }
            ]
          : [])
      ]
    : [];


  /** Selection, navigation and task actions shared by every hub section of a workspace. */
  const hubSectionProps = (projectId: string) => ({
    nowMs,
    selectedPaths,
    isStartingThreads,
    workflowActionsFor: (task: WorkspaceTaskSummary) => workflowActionsFor(projectId, task),
    onToggleSelection: (taskPath: string) => onToggleTaskSelection(projectId, taskPath),
    onOpen: (taskPath: string) => onOpenTask(projectId, taskPath),
    onOpenThread: onOpenTaskThread,
    onStart: (taskPath: string) => onStartTask(projectId, taskPath),
    onToggleComplete: (task: WorkspaceTaskSummary) =>
      onToggleTaskComplete(projectId, task.path, resolveTaskCompletionTogglePath(task.path, task.completed)),
    onDelete: (taskPath: string) => onDeleteTask(projectId, taskPath)
  });

  return (
    <section aria-label="Tasks hub" className="flex h-full min-h-0 min-w-0 flex-col bg-background">
      {viewMode === "hub" ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-6 sm:px-8 sm:py-8">
            <TaskCenterHeader
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              viewMode={viewMode}
              onViewModeChange={onViewModeChange}
              onSelectWorkspace={onSelectWorkspace}
              onCreateTask={onCreateTask}
              onGenerate={() => openGenerateDialog(null)}
              onImport={() => setIsImportTasksDialogOpen(true)}
              showCloseButton={showCloseButton}
              onClose={onClose}
            />

            {error && (
              <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
                {error}
              </p>
            )}

            {isLoading && !activeWorkspace?.tasks.length ? (
              <div role="status" className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                Loading tasks…
              </div>
            ) : !activeWorkspace || !hubModel ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-border/60 px-6 py-16 text-center">
                <FolderKanban className="size-5 text-muted-foreground/70" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-medium text-foreground">Choose a workspace to get started</h2>
                <p className="mt-1 text-xs text-muted-foreground">Your workspace tasks will appear here.</p>
              </div>
            ) : (
              <>
                <WorkspaceHubStatGrid stats={stats} />

                <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
                  <div className="flex min-w-0 flex-col gap-8">
                    {openTaskTabs.length > 0 && (
                      <section aria-labelledby="tasks-hub-open-tabs">
                        <WorkspaceHomeHeading id="tasks-hub-open-tabs" count={openTaskTabs.length}>
                          Continue
                        </WorkspaceHomeHeading>
                        <div className="flex flex-wrap gap-1.5">
                          {openTaskTabs.map((tab) => (
                            <button
                              key={tab.path}
                              type="button"
                              onClick={() => onFocusTaskTab(tab.path)}
                              className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border border-border/60 px-2.5 text-xs text-foreground/90 transition-colors hover:border-border hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <ListTodo className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="truncate">{tab.title}</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {hubModel.stats.total === 0 ? (
                      <div className="flex flex-col items-center rounded-xl border border-dashed border-border/60 px-6 py-14 text-center">
                        <ListTodo className="size-5 text-muted-foreground/70" aria-hidden="true" />
                        <h2 className="mt-3 text-sm font-medium text-foreground">No tasks yet</h2>
                        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                          Create a task or generate a plan from a spec or brief, then hand tasks off to agent threads.
                        </p>
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => onCreateTask(activeWorkspace.projectId)}
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                            New task
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => setIsImportTasksDialogOpen(true)}
                          >
                            <Plug className="size-3.5" aria-hidden="true" />
                            Import from connectors
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => openGenerateDialog(null)}
                          >
                            <Sparkles className="size-3.5" aria-hidden="true" />
                            Generate tasks
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {hubModel.dueSoonItems.length > 0 && (
                          <TaskHubSection
                            id="due-soon"
                            title="Due soon"
                            items={hubModel.dueSoonItems}
                            tone={hubModel.stats.overdueCount > 0 ? "attention" : "default"}
                            {...hubSectionProps(activeWorkspace.projectId)}
                          />
                        )}

                        <TaskHubSection
                          id="in-progress"
                          title="In progress"
                          items={hubModel.inProgressItems}
                          {...hubSectionProps(activeWorkspace.projectId)}
                        />

                        <TaskHubSection
                          id="up-next"
                          title="Up next"
                          items={hubModel.upNextItems}
                          {...hubSectionProps(activeWorkspace.projectId)}
                        />

                        <TaskHubSection
                          id="stale"
                          title="Needs attention"
                          items={hubModel.staleItems}
                          tone="attention"
                          {...hubSectionProps(activeWorkspace.projectId)}
                        />

                        <TaskHubSection
                          id="completed"
                          title="Recently completed"
                          items={hubModel.recentlyCompletedItems}
                          limit={5}
                          {...hubSectionProps(activeWorkspace.projectId)}
                        />
                      </>
                    )}
                  </div>

                  <aside aria-label="Tasks shortcuts and insights" className="flex min-w-0 flex-col gap-8">
                    <WorkspaceHubShortcuts id="actions" title="Jump to" items={shortcuts} />
                    <TaskHubSyncsCard
                      syncs={taskSyncs}
                      onImport={() => setIsImportTasksDialogOpen(true)}
                    />
                    <WorkspaceHubBreakdownCard id="sections" title="By section" entries={hubModel.bySection} mono={false} />
                    <TaskHubSpecsCard
                      specs={activeWorkspace.specs}
                      onGenerateFromSpec={(specPath) => openGenerateDialog(specPath)}
                    />
                  </aside>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="shrink-0 space-y-4 border-b border-border/60 px-6 pb-4 pt-6 sm:px-8 sm:pt-8">
            <TaskCenterHeader
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              viewMode={viewMode}
              onViewModeChange={onViewModeChange}
              onSelectWorkspace={onSelectWorkspace}
              onCreateTask={onCreateTask}
              onGenerate={() => openGenerateDialog(null)}
              onImport={() => setIsImportTasksDialogOpen(true)}
              showCloseButton={showCloseButton}
              onClose={onClose}
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-44 max-w-sm flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter board tasks…"
                  aria-label="Filter board tasks by title, path or source"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select
                value={status}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "open" || value === "completed" || value === "all") setStatus(value);
                }}
                className="h-8 w-36 text-xs"
                aria-label="Board task status"
              >
                <option value="open">Open tasks</option>
                <option value="completed">Completed</option>
                <option value="all">All tasks</option>
              </Select>
              <TaskSourceFilterSelect
                systems={sourceSystems}
                value={activeSourceFilter}
                onChange={setSourceFilter}
                className="h-8 w-40"
              />
            </div>
          </div>

          <div className="min-h-0 min-w-0 flex-1 overflow-auto px-6 py-5 sm:px-8">
            {error && (
              <p role="alert" className="mb-4 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
                {error}
              </p>
            )}

            {isLoading && !activeWorkspace?.tasks.length ? (
              <div role="status" className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                Loading tasks…
              </div>
            ) : !activeWorkspace ? (
              <div className="py-20 text-center">
                <FolderKanban className="mx-auto mb-4 size-7 text-muted-foreground/50" aria-hidden="true" />
                <h2 className="text-sm font-medium">Choose a workspace to get started</h2>
                <p className="mt-2 text-xs text-muted-foreground">Your project tasks will appear here.</p>
              </div>
            ) : (
              <div className="flex min-h-full items-start gap-3 pb-3">
                {boardGroups.map(({ section, tasks }) => (
                  <TaskBoardColumn
                    key={`${activeWorkspace.projectId}:${section.id}`}
                    section={section}
                    count={tasks.length}
                    canDelete={activeWorkspaceSections.length > 1}
                    canDrop={draggedTask?.projectId === activeWorkspace.projectId}
                    onDrop={() => {
                      if (!draggedTask) return;
                      const task = draggedTask;
                      setDraggedTask(null);
                      void onMoveTask(activeWorkspace.projectId, task.taskPath, section.id);
                    }}
                    onRename={(title) => onRenameSection(activeWorkspace.projectId, section.id, title)}
                    onDelete={() => onDeleteSection(activeWorkspace.projectId, section.id)}
                  >
                    {!tasks.length && (
                      <p className="px-3 py-8 text-center text-xs text-muted-foreground/70">
                        {query.trim() ? "No matching tasks" : "No tasks in this section"}
                      </p>
                    )}
                    {tasks.map((task) => (
                      <TaskItem
                        layout="board"
                        isStartingThreads={isStartingThreads}
                        key={task.path}
                        activeThread={activeTaskThreads.get(taskThreadKey(activeWorkspace.projectId, task.path)) ?? null}
                        onOpenThread={onOpenTaskThread}
                        selected={selectedTaskKeys.includes(`${activeWorkspace.projectId}:${task.path}`)}
                        task={task}
                        onToggleSelection={() => onToggleTaskSelection(activeWorkspace.projectId, task.path)}
                        onOpen={() => onOpenTask(activeWorkspace.projectId, task.path)}
                        onStart={() => onStartTask(activeWorkspace.projectId, task.path)}
                        onToggleComplete={() =>
                          onToggleTaskComplete(
                            activeWorkspace.projectId,
                            task.path,
                            resolveTaskCompletionTogglePath(task.path, task.completed)
                          )
                        }
                        onDelete={() => onDeleteTask(activeWorkspace.projectId, task.path)}
                        workflowActions={workflowActionsFor(activeWorkspace.projectId, task)}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", task.path);
                          setDraggedTask({
                            projectId: activeWorkspace.projectId,
                            taskPath: task.path
                          });
                        }}
                        onDragEnd={() => setDraggedTask(null)}
                      />
                    ))}
                  </TaskBoardColumn>
                ))}

                <form
                  className="w-56 shrink-0 rounded-xl border border-dashed border-border/60 p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitNewSection();
                  }}
                >
                  <label htmlFor="task-section-title" className="mb-2 block text-xs font-medium text-muted-foreground">
                    Add section
                  </label>
                  <div className="flex items-center gap-1">
                    <Input
                      id="task-section-title"
                      value={sectionDraft}
                      onChange={(event) => setSectionDraft(event.target.value)}
                      placeholder="Section name…"
                      className="h-8 min-w-0 text-xs"
                    />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      disabled={!sectionDraft.trim()}
                      aria-label="Add section"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </>
      )}

      {selectedTaskKeys.length > 0 && (
        <TaskSelectionBar
          selectedCount={selectedTaskKeys.length}
          isStartingThreads={isStartingThreads}
          onClearTaskSelection={props.onClearTaskSelection}
          onStartSelectedThreads={props.onStartSelectedThreads}
        />
      )}

      <ImportTasksDialog
        open={isImportTasksDialogOpen}
        projectId={activeWorkspace?.projectId ?? null}
        workspaceName={activeWorkspace?.projectName ?? "Workspace"}
        onOpenChange={setIsImportTasksDialogOpen}
        onOpenConnectorSettings={onOpenConnectorSettings}
        onLaunch={onLaunchTaskImport}
      />

      <GenerateTasksDialog
        open={isGenerateTasksDialogOpen}
        workspaces={workspaces.map((workspace) => ({
          projectId: workspace.projectId,
          projectName: workspace.projectName,
          projectRootPath: workspace.projectRootPath,
          specs: workspace.specs
        }))}
        defaultWorkspaceId={generateTasksRequest?.projectId ?? activeWorkspace?.projectId ?? null}
        defaultSpecPath={generateSpecPath ?? generateTasksRequest?.specPath ?? null}
        onOpenChange={(open) => {
          setIsGenerateTasksDialogOpen(open);
          if (!open) setGenerateSpecPath(null);
        }}
        onSubmit={async ({ projectId, brief, specPath }) => {
          await onGenerateTasks(projectId, brief, specPath);
          setIsGenerateTasksDialogOpen(false);
          setGenerateSpecPath(null);
        }}
      />
    </section>
  );
}
