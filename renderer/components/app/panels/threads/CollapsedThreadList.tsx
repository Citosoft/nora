import { Fragment } from "react";
import { MessagesSquare } from "lucide-react";
import { buildThreadRowPresentation } from "@/components/app/logic/thread-workspace/rowPresentation";
import type { ThreadRowStatusDotTone } from "@/components/app/types/thread-workspace/list.types";
import type { CollapsedThreadListProps } from "@/components/app/types/thread-workspace/navigation.types";
import { Tooltip } from "@/components/ui/tooltip";
import { ThreadRowContextMenu } from "./ThreadRowContextMenu";
import { ThreadRowIdentity } from "./ThreadRowIdentity";

const statusDotToneClass: Readonly<Record<ThreadRowStatusDotTone, string>> = {
  destructive: "bg-destructive",
  warning: "bg-amber-500",
  primary: "bg-primary",
  success: "bg-green-600 dark:bg-green-400"
};

/** Compact icon rail of curated threads shown when the main sidebar is collapsed in Threads mode. */
export function CollapsedThreadList({
  selection,
  showWorkspaces,
  workspaces,
  providerLabels,
  requests,
  loading,
  onOpen,
  onSetSettled,
  onRename,
  onDiscardDraft,
  onExpandSidebar
}: CollapsedThreadListProps) {
  const { sections, hiddenCount } = selection;
  const moreLabel = hiddenCount > 99 ? "99+" : `+${hiddenCount}`;
  const moreTooltip = `Expand sidebar to see ${hiddenCount} more ${hiddenCount === 1 ? "thread" : "threads"}`;
  return (
    <nav aria-label="Threads" className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1 py-1">
      {!sections.length && (
        <p role="status" className="sr-only">
          {loading ? "Loading threads…" : "No threads."}
        </p>
      )}
      {sections.map((section, sectionIndex) => (
        <Fragment key={section.id}>
          {sectionIndex > 0 && <div className="my-0.5 h-px w-5 shrink-0 bg-border/60" aria-hidden="true" />}
          {section.rows.map((row) => {
            const disabled = row.target.kind === "external" && row.target.disabled;
            const workspace = showWorkspaces
              ? workspaces.get(row.workspaceId) ?? { id: row.workspaceId, name: "Unavailable workspace" }
              : null;
            const { requestLabel, activityDate, ariaLabel, statusDot } = buildThreadRowPresentation(
              row,
              workspace,
              requests[row.id] ?? null
            );
            const hasIdentity = Boolean(row.group || row.bot || row.providerKind || row.target.kind === "draft");
            return (
              <ThreadRowContextMenu
                key={row.id}
                row={row}
                onSetSettled={onSetSettled}
                onRename={onRename}
                onDiscardDraft={onDiscardDraft}
              >
                <div className="shrink-0">
                  <Tooltip
                    side="right"
                    content={
                      <>
                        <strong className="block font-bold">{row.title}</strong>
                        <span className="block">
                          {`${workspace ? `${workspace.name} · ` : ""}${row.status}${requestLabel ? ` · ${requestLabel}` : ""}`}
                        </span>
                        {row.waitingOn && <span className="block">{row.waitingOn.name} is waiting for you</span>}
                        {row.model && <span className="block">Model: {row.model}</span>}
                        {activityDate && <span className="block">{activityDate}</span>}
                      </>
                    }
                  >
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={ariaLabel}
                      aria-current={row.selected ? "page" : undefined}
                      onClick={() => onOpen(row)}
                      className={`relative flex size-8 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${row.selected ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
                    >
                      {hasIdentity ? (
                        <ThreadRowIdentity
                          row={row}
                          providerLabel={row.providerKind ? providerLabels.get(row.providerKind) : undefined}
                          size="sm"
                        />
                      ) : (
                        <MessagesSquare className="size-4" aria-hidden="true" />
                      )}
                      {statusDot && (
                        <span
                          aria-hidden="true"
                          className={`absolute right-0.5 top-0.5 size-2 rounded-full ring-2 ring-background ${statusDotToneClass[statusDot.tone]} ${statusDot.pulse ? "motion-safe:animate-pulse" : ""}`}
                        />
                      )}
                    </button>
                  </Tooltip>
                </div>
              </ThreadRowContextMenu>
            );
          })}
        </Fragment>
      ))}
      {hiddenCount > 0 && onExpandSidebar && (
        <Tooltip side="right" content={moreTooltip}>
          <button
            type="button"
            aria-label={moreTooltip}
            onClick={onExpandSidebar}
            className="mt-0.5 flex h-7 min-w-8 shrink-0 items-center justify-center rounded-md px-1 text-[11px] font-medium tabular-nums text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {moreLabel}
          </button>
        </Tooltip>
      )}
    </nav>
  );
}
