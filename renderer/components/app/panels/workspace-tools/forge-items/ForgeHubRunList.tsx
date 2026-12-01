import { formatRelativeForgeAge } from "@/components/app/logic/forge-items/hub";
import { resolveForgeWorkflowRunBadgeVariant } from "@/components/app/logic/forgeWorkflowRunUi";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { ForgeHubRunListProps } from "@/components/app/types/forge-items/hub.types";
import { cn } from "@/lib/utils";

const RUN_STATUS_DOT: Readonly<Record<ReturnType<typeof resolveForgeWorkflowRunBadgeVariant>, string>> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500 motion-safe:animate-pulse",
  destructive: "bg-rose-500",
  outline: "bg-muted-foreground/50"
};

/** Recent CI runs or pipelines as compact rows with a pixel status marker instead of badges. */
export function ForgeHubRunList({ title, runs, nowMs, onOpenRun }: ForgeHubRunListProps) {
  if (!runs.length) return null;

  return (
    <section aria-labelledby="forge-hub-ci-runs">
      <WorkspaceHomeHeading id="forge-hub-ci-runs" count={runs.length}>{title}</WorkspaceHomeHeading>
      <ul className="-mx-2">
        {runs.map((run) => {
          const statusLabel = (run.conclusion ?? run.status).replace(/_/g, " ");
          const variant = resolveForgeWorkflowRunBadgeVariant(run.conclusion, run.status);
          return (
            <li key={run.id}>
              <button
                type="button"
                onClick={() => onOpenRun(run)}
                aria-label={`${run.name}, ${statusLabel}`}
                className="flex w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-[1px]", RUN_STATUS_DOT[variant])} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-foreground">{run.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {[run.branch, formatRelativeForgeAge(run.updatedAt, nowMs)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] capitalize text-muted-foreground">{statusLabel}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
