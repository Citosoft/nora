import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useExperience } from "@/components/app/hooks/useExperience";
import { bindingModelName } from "@shared/providers/modelName";
import { ChevronDown, ChevronUp, GitBranch, Info } from "lucide-react";
import { formatChangeTotals } from "@/components/app/logic/thread-workspace/insights";
import { formatAgentMode } from "@/components/app/logic/utils";
import type { ThreadInsightsPanelProps } from "@/components/app/types/threadInsights.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useId } from "react";
import { ThreadAccessBadge } from "../threads/ThreadAccessBadge";
import { ThreadIdePicker } from "./ThreadIdePicker";
import { ThreadRunSection } from "./ThreadRunSection";
import { DiffCounts } from "./DiffCounts";
import { ThreadComputer } from "./ThreadComputer";
import { ThreadConnectors } from "./ThreadConnectors";
import { NoraThreadConnectors } from "./NoraThreadConnectors";
import { connectorSubjectOf } from "@shared/connectors/access";
import { ThreadSubagents } from "./ThreadSubagents";
import { ThreadSkills } from "./ThreadSkills";
import { ThreadBranchSection } from "./ThreadBranchSection";
import { ThreadOutputs } from "./ThreadOutputs";
import { ThreadWebSources } from "./ThreadWebSources";
import { ThreadPinnedMessages } from "./ThreadPinnedMessages";
import { ThreadInsightsSectionsContextMenu } from "./ThreadInsightsSectionsContextMenu";
import { ThreadInsightsSectionsDropdown } from "./ThreadInsightsSectionsDropdown";
import { useThreadInsightsSections } from "@/components/app/hooks/useThreadInsightsSections";

export function ThreadInsightsPanel({ header, providerLabel, connectors, skills, changes, subagents, outputs, webSources, branch, pins, expanded, compact = false, busy, canSettle, hasOlderHistory, onToggle, onLoadHistory, onOpenOutput, onSettleChange, accessToggle }: ThreadInsightsPanelProps) {
  const work = useExperience() === "work";
  const remoteHost = useRemoteHost();
  const detailsId = useId();
  const sections = useThreadInsightsSections();
  const show = sections.isVisible;
  const conversation = header.conversation;
  const active = header.activeRuns[0];
  const accessLabel = formatAgentMode(conversation.workspace.access);
  const branchChanges = branch.changes.status === "ready" ? branch.changes.value : null;
  // Live agent work outranks change counts while the panel is collapsed; the checkout's branch diff outranks turn evidence.
  const compactSummary = work ? "Thread details" : subagents.running ? `${subagents.running} ${subagents.running === 1 ? "subagent" : "subagents"} running`
    : branchChanges ? formatChangeTotals(branchChanges, branchChanges.partial)
    : changes.status === "ready" && changes.scope === "turn" && changes.additions !== null && changes.deletions !== null
    ? formatChangeTotals({ files: changes.files, additions: changes.additions, deletions: changes.deletions }, changes.partial)
    : "Thread details";
  const compactTrigger = compact && !expanded;
  return <ThreadInsightsSectionsContextMenu visibility={sections}><aside
    className={cn(
      "thread-insights flex max-w-[calc(100%-2rem)] shrink-0 flex-col self-end rounded-lg border border-border/70 bg-card/95 shadow-lg backdrop-blur",
      compactTrigger ? "w-auto" : "w-72"
    )}
    aria-label="Thread details"
    data-compact={compact ? "true" : undefined}
    onKeyDown={(event) => {
      if (compact && expanded && event.key === "Escape") {
        event.preventDefault();
        onToggle();
      }
    }}>
    <div className={cn("flex shrink-0 items-center gap-0.5", compactTrigger ? "pr-0" : "pr-1.5")}>
      <button type="button" className={cn(
        "flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compactTrigger ? "px-2.5 py-2" : "py-3 pl-3.5 pr-1.5"
      )} onClick={onToggle} aria-expanded={expanded} aria-controls={detailsId}
        aria-label={compactTrigger ? "Show thread details" : undefined}
        title={compactTrigger ? `${accessLabel} · ${compactSummary}${remoteHost ? ` · On ${remoteHost.name}` : ""}` : undefined}>
        <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{expanded ? "Thread details" : compact ? "Details" : `${accessLabel} · ${compactSummary}`}</span>
        {expanded ? <ChevronUp className="size-3.5 text-muted-foreground" aria-hidden="true" /> : <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />}
      </button>
      {!compactTrigger && <ThreadInsightsSectionsDropdown visibility={sections} />}
    </div>
    {expanded && <div id={detailsId} className="thin-scrollbar min-h-0 max-h-[min(70vh,44rem)] flex-1 space-y-3 overflow-y-auto border-t border-border/50 px-3.5 pb-3.5 pt-3 text-xs [&>*:first-child]:border-t-0 [&>*:first-child]:pt-0">
      <ThreadComputer />
      {show("overview") && <div className="space-y-1">
        <p className="truncate font-medium" title={conversation.title}>{conversation.title}</p>
        <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-muted-foreground">
          <ThreadAccessBadge access={conversation.workspace.access} disabled={accessToggle?.disabled}
            onToggle={accessToggle?.onToggle} />
          <span>{conversation.archivedAt ? "Settled" : active ? active.state.replaceAll("-", " ") : "Ready"} · {bindingModelName(conversation.provider)}</span>
        </p>
        {!work && conversation.workspace.branch && <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground"><GitBranch className="size-3 shrink-0" aria-hidden="true" /><span className="truncate" title={conversation.workspace.branch}>{conversation.workspace.branch}</span></p>}
      </div>}
      {show("pinned") && <ThreadPinnedMessages pins={pins} />}
      {!work && !remoteHost && show("ide") &&<ThreadIdePicker key={conversation.id} workspace={conversation.workspace} />}
      {!work && !remoteHost && show("run") && <ThreadRunSection key={conversation.id} workspace={conversation.workspace} />}
      {show("subagents") && subagents.agents.length > 0 && <ThreadSubagents summary={subagents} />}
      {!work && show("changes") && <div className="space-y-2 border-t border-border/50 pt-3">
        <p className="font-medium">Reviewed changes</p>
        {changes.status === "ready" ? <>
          <div className="flex items-center justify-between gap-2 tabular-nums"><span>{changes.files} {changes.files === 1 ? "file" : "files"}</span>{changes.scope === "turn" && changes.additions !== null && changes.deletions !== null && <DiffCounts counts={{ additions: changes.additions, deletions: changes.deletions }} />}</div>
          <p className="text-[9px] leading-relaxed text-muted-foreground">{changes.scope === "workspace" ? "Workspace snapshot; thread-specific counts unavailable." : `${changes.partial ? "Partial totals from" : "Observed edits across"} ${changes.reviews} reviewed ${changes.reviews === 1 ? "turn" : "turns"}.`}</p>
        </> : <p className="text-muted-foreground">{changes.status === "pending" ? "Changes appear after a turn is reviewed." : "Review evidence is unavailable."}</p>}
        {hasOlderHistory && <Button variant="ghost" size="sm" className="h-7 px-0 text-[10px]" onClick={onLoadHistory}>Include earlier messages</Button>}
      </div>}
      {show("outputs") && <ThreadOutputs outputs={outputs} partial={hasOlderHistory} onOpen={onOpenOutput} />}
      {show("web-sources") && webSources.length > 0 && <ThreadWebSources sources={webSources} partial={hasOlderHistory} />}
      {!work && show("branch") && <ThreadBranchSection branch={branch} />}
      {show("connectors") && connectors && <ThreadConnectors connectors={connectors} />}
      {/* Group and direct chats run on Nora's coordinators, which get no connectors. */}
      {!remoteHost && show("nora-connectors") && !conversation.group && !conversation.direct && <NoraThreadConnectors subject={connectorSubjectOf(conversation)} />}
      {show("skills") && skills && <ThreadSkills skills={skills} />}
      <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-3 text-[9px] text-muted-foreground"><span className="truncate">{providerLabel} · {conversation.provider.permissionPolicy}</span><Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]" disabled={busy || !canSettle} onClick={onSettleChange}>{conversation.archivedAt ? "Reopen" : "Settle"}</Button></div>
    </div>}
  </aside></ThreadInsightsSectionsContextMenu>;
}
