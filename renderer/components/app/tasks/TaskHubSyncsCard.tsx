import { AlertCircle, LoaderCircle, Pause, Play, Plug, RefreshCw, Trash2 } from "lucide-react";
import { formatTaskImportInterval } from "@shared/tasks/importSources";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { formatRelativeForgeAge } from "@/components/app/logic/forge-items/hub";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { TaskHubSyncsCardProps } from "@/components/app/types/tasks/importDialog.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Right-rail list of direct-MCP repeatable task import sources configured for this workspace (runs without an LLM). */
export function TaskHubSyncsCard({ syncs, onImport }: TaskHubSyncsCardProps) {
  const { connectors } = useNoraConnectors();
  const nowMs = useThreadTime();

  if (!syncs.sources.length) return null;

  const connectorById = new Map((connectors ?? []).map((connector) => [connector.id, connector]));

  return (
    <section aria-labelledby="tasks-hub-syncs">
      <WorkspaceHomeHeading
        id="tasks-hub-syncs"
        count={syncs.sources.length}
        action={(
          <button
            type="button"
            onClick={onImport}
            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Add
          </button>
        )}
      >
        Automated syncs
      </WorkspaceHomeHeading>

      {syncs.error && (
        <p role="alert" className="mb-2 text-xs text-destructive">
          {syncs.error}
        </p>
      )}

      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
        {syncs.sources.map((source) => {
          const connector = connectorById.get(source.connectorId);
          const isBusy = syncs.busySourceId === source.id || source.lastSyncStatus === "syncing";
          const isError = source.lastSyncStatus === "error";
          const lastAge = source.lastSyncAt ? formatRelativeForgeAge(source.lastSyncAt, nowMs) : "";
          const cadence = source.enabled ? formatTaskImportInterval(source.intervalMinutes) : "Paused";
          const subtitle = [cadence, lastAge ? `synced ${lastAge}` : null].filter(Boolean).join(" · ");

          return (
            <li key={source.id} className="group px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                {connector ? (
                  <McpServerLogo logo={connector.logo} />
                ) : (
                  <Plug className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-xs font-medium", source.enabled ? "text-foreground" : "text-muted-foreground")}>
                    {source.name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground" title={source.tool}>
                    {subtitle}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-foreground"
                    disabled={isBusy}
                    onClick={() => void syncs.runNow(source.id)}
                    aria-label={`Sync ${source.name} now`}
                    tooltip="Sync now (direct MCP)"
                  >
                    {isBusy ? (
                      <LoaderCircle className="size-3 motion-safe:animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="size-3" aria-hidden="true" />
                    )}
                  </Button>
                  {source.intervalMinutes !== null && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 text-muted-foreground hover:text-foreground"
                      disabled={isBusy}
                      onClick={() => void syncs.setEnabled(source.id, !source.enabled)}
                      aria-label={source.enabled ? `Pause ${source.name}` : `Resume ${source.name}`}
                      tooltip={source.enabled ? "Pause automatic sync" : "Resume automatic sync"}
                    >
                      {source.enabled ? (
                        <Pause className="size-3" aria-hidden="true" />
                      ) : (
                        <Play className="size-3" aria-hidden="true" />
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                    disabled={isBusy}
                    onClick={() => void syncs.remove(source.id)}
                    aria-label={`Remove ${source.name}`}
                    tooltip="Remove import source"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              {isError && source.lastSyncMessage && (
                <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-destructive">
                  <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  <span className="line-clamp-2">{source.lastSyncMessage}</span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
