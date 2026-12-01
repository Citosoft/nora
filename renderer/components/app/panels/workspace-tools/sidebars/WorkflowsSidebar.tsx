import { Pencil, Play, Repeat2 } from "lucide-react";
import { useWorkflowLaunch } from "@/components/app/hooks/useWorkflowLaunch";
import { useWorkspaceLoops } from "@/components/app/hooks/useWorkspaceLoops";
import { loopRunStageStatus } from "@/components/app/logic/loopRunPresentation";
import { filterBySearchText } from "@/components/app/logic/workspace-navigation/toolSidebars";
import { WorkflowRunStatusIcon } from "@/components/app/panels/workspace-tools/workflows/run/WorkflowRunStatusIcon";
import type { WorkflowsSidebarProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";

/** Workflows mode in the main sidebar: saved workflow definitions and recent runs. */
export function WorkflowsSidebar({ projectId, query, collapsed }: WorkflowsSidebarProps) {
  const loops = useWorkspaceLoops(projectId);
  const { openDesigner, runWorkflow, openRun } = useWorkflowLaunch();

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const definitions = filterBySearchText(
    loops.definitions,
    query,
    (definition) => `${definition.name} ${definition.description}`
  );
  const runs = filterBySearchText(
    loops.runs,
    query,
    (run) => `${run.definition.name} ${run.objective} ${run.status}`
  );

  return (
    <nav aria-label="Workspace workflows" className="min-h-0 w-full flex-1 space-y-4 overflow-y-auto px-3 pb-2">
      {loops.errorMessage && <p role="alert" className="px-2 text-xs text-destructive">{loops.errorMessage}</p>}

      <section aria-labelledby="workflows-sidebar-saved">
        <h3 id="workflows-sidebar-saved" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">Saved workflows</span>
          <span className="text-[9px] tabular-nums">{definitions.length}</span>
        </h3>
        {definitions.length > 0 ? (
          <ul className="space-y-0.5">
            {definitions.map((definition) => (
              <li
                key={definition.id}
                className="group flex items-center rounded-md text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              >
                <button
                  type="button"
                  onClick={() => runWorkflow(projectId, definition.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Repeat2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-foreground">{definition.name}</span>
                    <span className="block truncate text-[11px] opacity-70">
                      {definition.stages.length} {definition.stages.length === 1 ? "stage" : "stages"}
                    </span>
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                  aria-label={`Run ${definition.name}`}
                  tooltip="Run workflow"
                  onClick={() => runWorkflow(projectId, definition.id)}
                >
                  <Play className="size-3" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                  aria-label={`Edit ${definition.name}`}
                  tooltip="Edit workflow"
                  onClick={() => openDesigner(projectId, definition.id)}
                >
                  <Pencil className="size-3" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {loops.isLoading ? "Loading workflows…" : query.trim() ? "No matching workflows." : "No saved workflows yet."}
          </p>
        )}
      </section>

      <section aria-labelledby="workflows-sidebar-runs">
        <h3 id="workflows-sidebar-runs" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">Runs</span>
          <span className="text-[9px] tabular-nums">{runs.length}</span>
        </h3>
        {runs.length > 0 ? (
          <ul className="space-y-0.5">
            {runs.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => openRun(projectId, run.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <WorkflowRunStatusIcon status={loopRunStageStatus(run.status)} className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-foreground">{run.definition.name}</span>
                    <span className="block truncate text-[11px] opacity-70">{run.objective || run.status}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {query.trim() ? "No matching runs." : "No workflow runs yet."}
          </p>
        )}
      </section>
    </nav>
  );
}
