import { Columns3, LayoutGrid, Plug, Plus, Sparkles, X } from "lucide-react";
import type { TaskCenterHeaderProps } from "@/components/app/types/taskCenter.types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Flat v2 hub header for Tasks: workspace kicker, title, Hub/Board toggle, and primary actions. */
export function TaskCenterHeader({
  workspaces,
  activeWorkspace,
  viewMode,
  onViewModeChange,
  onSelectWorkspace,
  onCreateTask,
  onGenerate,
  onImport,
  showCloseButton = false,
  onClose
}: TaskCenterHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {workspaces.length > 1 && activeWorkspace ? (
            <Select
              value={activeWorkspace.projectId}
              onChange={(event) => onSelectWorkspace(event.target.value)}
              className="h-7 w-44 text-xs"
              aria-label="Task workspace"
            >
              {workspaces.map((workspace) => (
                <option key={workspace.projectId} value={workspace.projectId}>
                  {workspace.projectName}
                </option>
              ))}
            </Select>
          ) : (
            <span className="truncate" title={activeWorkspace?.projectRootPath}>
              {activeWorkspace?.projectName ?? "Workspace"}
            </span>
          )}
          <span aria-hidden="true" className="text-muted-foreground/50">·</span>
          <span className="font-mono text-[11px]">.nora/tasks</span>
        </div>
        <h1 className="pixel-text-in mt-1 text-2xl font-semibold tracking-tight text-foreground">Tasks</h1>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label="Tasks view"
          className="inline-flex h-8 items-center gap-0.5 rounded-md border border-border/60 bg-muted/35 p-0.5"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={viewMode === "hub"}
            onClick={() => onViewModeChange("hub")}
            className={cn(
              "h-7 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground",
              viewMode === "hub" && "bg-background text-foreground shadow-xs"
            )}
          >
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            Hub
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={viewMode === "board"}
            onClick={() => onViewModeChange("board")}
            className={cn(
              "h-7 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground",
              viewMode === "board" && "bg-background text-foreground shadow-xs"
            )}
          >
            <Columns3 className="size-3.5" aria-hidden="true" />
            Board
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          onClick={onImport}
          disabled={!activeWorkspace}
          tooltip={!activeWorkspace ? "Open a workspace first" : undefined}
        >
          <Plug className="size-3.5" aria-hidden="true" />
          Import
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          onClick={onGenerate}
          disabled={!activeWorkspace}
          tooltip={!activeWorkspace ? "Open a workspace first" : undefined}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Generate
        </Button>

        <Button
          type="button"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => activeWorkspace && onCreateTask(activeWorkspace.projectId)}
          disabled={!activeWorkspace}
          tooltip={!activeWorkspace ? "Open a workspace first" : undefined}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          New task
        </Button>

        {showCloseButton && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onClose}
            aria-label="Close tasks"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </header>
  );
}
