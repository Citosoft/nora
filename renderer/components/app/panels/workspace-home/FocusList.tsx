import {
  focusMutePattern,
  focusSnoozeTimestamp,
  groupFocusBuckets,
  unreadRepositoriesMessage
} from "@/components/app/logic/workspace-home/review";
import { reviewPauseMessage } from "@/components/app/logic/workspace-home/reviewTiming";
import { useCallback, useMemo, useState } from "react";
import { CircleCheck, Clock, RefreshCw, Settings } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useInboxOpen } from "@/components/app/hooks/useInboxOpen";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import type { FocusItem, FocusListProps, FocusSnoozePreset } from "@/components/app/types/workspace-home/focus.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FocusItemRow } from "./FocusItemRow";

const statusText = {
  disabled: "",
  "model-unavailable": "Review unavailable. Check your Simple AI Tasks model in Settings → AI.",
  ready: "", failed: "Nora couldn’t review Home.", incomplete: "Some email suggestions use previews."
};

const ALL_WORKSPACES = "__all__";
const UNMATCHED_WORKSPACE = "__general__";

export function FocusList({
  focus,
  names,
  now,
  defaultWorkspaceId,
  botsForWorkspace,
  onThread,
  onNewThread,
  onDelegateBot,
  onConnect
}: FocusListProps) {
  const { open } = useInboxOpen();
  const { onOpenIntegrationsSettings, onOpenHomeTriageSettings } = useWorkspaceSidebarPorts();
  const {
    enabled,
    limits,
    review,
    loading,
    refresh,
    sendCommand,
    visibleItems: visibleSuggestions,
    totalHidden,
    hideLocal,
    clearLocalHidden,
    state,
    onOpenTask,
    createWorkspaceTask
  } = focus;
  const [expanded, setExpanded] = useState(false);
  const [workspaceFilter, setWorkspaceFilter] = useState<string>(ALL_WORKSPACES);
  const [feedback, setFeedback] = useState("");

  /** What an item is filtered under: its workspace here, the other computer it is on, or neither. */
  const placeOf = useCallback((item: FocusItem): string => item.computer ? `computer:${item.computer.runtimeId}`
    : item.workspaceId && names.has(item.workspaceId) ? item.workspaceId : UNMATCHED_WORKSPACE, [names]);
  const workspaceChips = useMemo(() => {
    const counts = new Map<string, number>();
    const computers = new Map<string, string>();
    for (const item of visibleSuggestions) {
      const id = placeOf(item);
      if (item.computer) computers.set(id, item.computer.name);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const chips: Array<{ id: string; label: string; count: number }> = [];
    for (const [id, count] of counts.entries()) {
      if (id === UNMATCHED_WORKSPACE) continue;
      chips.push({ id, label: computers.get(id) ?? names.get(id) ?? id, count });
    }
    chips.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    const unmatched = counts.get(UNMATCHED_WORKSPACE) ?? 0;
    if (unmatched > 0) chips.push({ id: UNMATCHED_WORKSPACE, label: "General", count: unmatched });
    return chips;
  }, [visibleSuggestions, placeOf]);

  const activeFilter = workspaceFilter === ALL_WORKSPACES || workspaceChips.some((chip) => chip.id === workspaceFilter)
    ? workspaceFilter : ALL_WORKSPACES;

  const filteredItems = useMemo(() => {
    if (activeFilter === ALL_WORKSPACES) return visibleSuggestions;
    return visibleSuggestions.filter((item) => placeOf(item) === activeFilter);
  }, [visibleSuggestions, activeFilter, placeOf]);

  const buckets = useMemo(() => groupFocusBuckets(filteredItems), [filteredItems]);
  const mainActions = expanded ? buckets.action : buckets.action.slice(0, 5);

  const activate = ({ target, computer }: FocusItem) => {
    setFeedback("");
    switch (target.kind) {
      case "task": return onOpenTask(target.projectId, target.path);
      case "agenda": return document.getElementById(`agenda-${target.key}`)?.focus();
      case "row": return onThread(target.row, computer ?? null);
      case "inbox": return open(target.entry, computer?.runtimeId);
      case "external":
        if (target.url) void noraSystemClient.openExternalUrl(target.url).catch(() => setFeedback("Couldn’t open the link."));
        return;
      case "mail":
        if (target.url) void noraSystemClient.openExternalUrl(target.url).catch(() => setFeedback("Couldn’t open the email."));
        else void noraSystemClient.copyText(target.lookup).then(() => setFeedback("Copied. Paste into your mail app’s search field."),
          () => setFeedback("Couldn’t copy the search text."));
        return;
    }
  };

  const handleDone = (item: FocusItem) => {
    if (enabled && item.key) {
      void sendCommand({ kind: "done", key: item.key }).catch(() => setFeedback("Couldn’t mark item done."));
    } else {
      hideLocal(item.id);
    }
  };

  const handleSnooze = (item: FocusItem, preset: FocusSnoozePreset) => {
    if (enabled && item.key) {
      const until = focusSnoozeTimestamp(preset, Date.now());
      void sendCommand({ kind: "snooze", key: item.key, until })
        .then(() => setFeedback("Snoozed."))
        .catch(() => setFeedback("Couldn’t snooze item."));
    } else {
      hideLocal(item.id);
    }
  };

  const handleMute = (item: FocusItem) => {
    if (enabled && item.key) {
      void sendCommand({ kind: "mute", key: item.key, pattern: focusMutePattern(item) })
        .then(() => setFeedback("Got it — Nora will suggest less like this."))
        .catch(() => setFeedback("Couldn’t save preference."));
    } else {
      hideLocal(item.id);
    }
  };

  const handleRestore = () => {
    clearLocalHidden();
    if (enabled && (review?.hiddenCount ?? 0) > 0) {
      void sendCommand({ kind: "restore-hidden" }).catch(() => setFeedback("Couldn’t restore hidden items."));
    }
  };

  const handleClearMutes = () => {
    if (enabled && (review?.mutedCount ?? 0) > 0) {
      void sendCommand({ kind: "clear-mutes" })
        .then(() => setFeedback("Cleared ignored triage preferences."))
        .catch(() => setFeedback("Couldn’t clear preferences."));
    }
  };

  const renderRow = (item: FocusItem) => {
    const workspaceName = item.workspaceId ? names.get(item.workspaceId) : undefined;
    // Starting work from an item happens in this computer's workspaces, so items on another computer do not offer it.
    const targetWorkspace = item.computer ? undefined : item.workspaceId ?? defaultWorkspaceId ?? undefined;
    const bots = targetWorkspace && botsForWorkspace ? botsForWorkspace(targetWorkspace) : [];
    return (
      <FocusItemRow
        key={item.id}
        item={item}
        now={now}
        workspaceName={workspaceName}
        actionWorkspaceId={targetWorkspace}
        bots={bots}
        onActivate={activate}
        onNewThread={onNewThread}
        onDelegateBot={onDelegateBot}
        onAddTask={(projectId, contextText) => { void createWorkspaceTask(projectId, { contextText }); }}
        onDone={handleDone}
        onSnooze={handleSnooze}
        onMute={handleMute}
      />
    );
  };

  const mutedCount = review?.mutedCount ?? 0;
  const notice = review?.status === "limited" ? reviewPauseMessage(review, limits) : review && statusText[review.status];
  const status = loading ? "Reviewing your next steps…" : notice;
  const mail = review?.mail;

  return <section aria-labelledby="focus-title" className="overflow-hidden rounded-xl border bg-card">
    <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
      <CircleCheck className="size-4 text-primary" aria-hidden="true" />
      <h2 id="focus-title" className="flex-1 text-sm font-semibold">{enabled ? "Nora’s suggested next steps" : "Needs attention"}</h2>
      {totalHidden > 0 && (
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={handleRestore}>Restore hidden ({totalHidden})</Button>
      )}
      {mutedCount > 0 && (
        <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={handleClearMutes}>
          Reset muted ({mutedCount})
        </Button>
      )}
      {enabled && <Button variant="ghost" size="icon" className="size-7" disabled={loading} onClick={refresh} aria-label="Refresh Home suggestions">
        <RefreshCw className="size-3.5" /></Button>}
      <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={onOpenHomeTriageSettings}
        aria-label="Configure Home triage" tooltip="Configure Home triage">
        <Settings className="size-3.5" aria-hidden="true" />
      </Button>
    </header>
    {review?.brief && (
      <div className="border-b bg-muted/30 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
        {review.brief}
      </div>
    )}
    {workspaceChips.length > 1 && (
      <div role="group" aria-label="Filter suggestions by workspace" className="flex flex-wrap items-center gap-1.5 border-b px-4 py-2">
        <button
          type="button"
          aria-pressed={activeFilter === ALL_WORKSPACES}
          onClick={() => setWorkspaceFilter(ALL_WORKSPACES)}
          className={cn(
            "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
            activeFilter === ALL_WORKSPACES
              ? "border-primary/50 bg-primary/10 font-medium text-foreground"
              : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted"
          )}
        >
          All ({visibleSuggestions.length})
        </button>
        {workspaceChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={activeFilter === chip.id}
            onClick={() => setWorkspaceFilter(chip.id)}
            className={cn(
              "max-w-[180px] truncate rounded-full border px-2.5 py-0.5 text-xs transition-colors",
              activeFilter === chip.id
                ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted"
            )}
          >
            {chip.label} ({chip.count})
          </button>
        ))}
      </div>
    )}
    {buckets.top.length > 0 && (
      <div className="border-b bg-primary/[0.03]">
        <div className="border-b px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
          Start here
        </div>
        {buckets.top.map(renderRow)}
      </div>
    )}
    {mainActions.map(renderRow)}
    {buckets.action.length > 5 && <Button variant="ghost" className="w-full text-xs" onClick={() => setExpanded(!expanded)}>
      {expanded ? "Show fewer" : `Show ${buckets.action.length - 5} more`}</Button>}
    {buckets.waiting.length > 0 && (
      <div className="border-t">
        <div className="flex items-center gap-1.5 border-b bg-muted/20 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <Clock className="size-3" aria-hidden="true" />
          <span>Waiting on others ({buckets.waiting.length})</span>
        </div>
        {buckets.waiting.map(renderRow)}
      </div>
    )}
    {!filteredItems.length && !loading && !state.loading && !state.error && !status && <p className="px-4 py-3 text-sm text-muted-foreground">No suggested actions right now.</p>}
    {(state.error || feedback || status) && <p role="status" className="px-4 py-2 text-xs text-muted-foreground">
      {state.error} {feedback} {status}</p>}
    {review?.unreadRepositories && <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-xs text-muted-foreground">
      <p role="status" className="min-w-0 flex-1">{unreadRepositoriesMessage(review.unreadRepositories)}</p>
      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onOpenIntegrationsSettings}>Open Integrations</Button>
    </div>}
    {(mail === "failed" || mail === "incomplete") && <p role="status" className="px-4 py-2 text-xs text-muted-foreground">Some email messages couldn’t be checked.</p>}
    {mail === "unselected" && <p className="px-4 py-2 text-xs text-muted-foreground">Choose email connections in Settings → AI → Home triage.</p>}
    {onConnect && (mail === "not-connected" || mail === "needs-sign-in") &&
      <Button variant="ghost" size="sm" className="m-1 text-xs" onClick={onConnect}>Connect email for follow-ups</Button>}
  </section>;
}
