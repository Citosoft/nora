import { useCallback, useMemo, useState } from "react";
import { CircleAlert, CircleCheck, Inbox, Layers, Radio } from "lucide-react";
import { effectiveBots } from "@shared/bots/catalog";
import { useHomeFocus } from "@/components/app/hooks/useHomeFocus";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { useWorkThreadVisibility } from "@/components/app/hooks/useWorkThreadVisibility";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useOpenRemoteThread } from "@/components/app/hooks/useOpenRemoteThread";
import { useRemoteThreads } from "@/components/app/hooks/useRemoteThreads";
import { itemComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { homeThreadRows } from "@/components/app/logic/workspace-home/homeThreads";
import type { ItemComputer } from "@/components/app/types/remoteRuntimes.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import { dashboardThreads } from "@/components/app/logic/workspace-home/activity";
import type { GlobalActivityProps, GlobalHomeTab } from "@/components/app/types/workspace-home/home.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useTodayAgenda } from "@/components/app/hooks/useTodayAgenda";
import { TodaySection } from "./work-home/TodaySection";
import { FocusList } from "./FocusList";
import { HomeOrganizationCard } from "./HomeOrganizationCard";
import { WorkspaceHomeThreadRow } from "./WorkspaceHomeThreadRow";

const filters = {
  all: { label: "Open threads", icon: Layers, tone: "text-foreground bg-muted", empty: "No open threads yet. Open a workspace to start one." },
  needsYou: { label: "Needs you", icon: CircleAlert, tone: "text-amber-700 dark:text-amber-400 bg-amber-500/10", empty: "No threads need your attention." },
  inProgress: { label: "In progress", icon: Radio, tone: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10", empty: "No threads running or queued." },
  unread: { label: "Unread", icon: Inbox, tone: "text-blue-700 dark:text-blue-400 bg-blue-500/10", empty: "You’re caught up." }
};
const pageSize = 8;

export function GlobalActivity({ children, onConnect, calendarWorkspaceId }: GlobalActivityProps) {
  const { state, openRow, openDraft, refresh } = useThreadNavigationPorts();
  const { closeGlobalHome } = useWorkspaceNavigation();
  const { visibility } = useWorkThreadVisibility();
  const now = useThreadTime();
  const agenda = useTodayAgenda(calendarWorkspaceId, now);
  const [activeTab, setActiveTab] = useState<GlobalHomeTab>("triage");
  const [filter, setFilter] = useState<keyof typeof filters>("all");
  const [limit, setLimit] = useState(pageSize);
  const openRemoteThread = useOpenRemoteThread();
  const remoteThreads = useRemoteThreads();
  const here = useMemo(() => homeThreadRows(state, visibility, null), [state, visibility]);
  const elsewhere = useMemo(() => remoteThreads.map(({ host, state: threads }) => ({ computer: itemComputer(host), inbox: host.inboxItems,
    rows: homeThreadRows(threads, visibility, itemComputer(host)), names: new Map(threads.boot.workspaces.map((workspace) => [workspace.id, workspace.name])) })), [remoteThreads, visibility]);
  const groups = useMemo(() => dashboardThreads([...here, ...elsewhere.flatMap((entry) => entry.rows)]), [here, elsewhere]);
  const names = useMemo(() => new Map(state.boot.workspaces.map((workspace) => [workspace.id, workspace.name])), [state.boot.workspaces]);
  const focus = useHomeFocus({ agenda, rows: here, names, now, elsewhere });
  const rows = groups[filter];
  const onThread = (entry: ThreadNavigationRow, computer: ItemComputer | null) => {
    if (computer) { if (entry.target.kind === "thread") void openRemoteThread(computer.runtimeId, entry.target.conversationId); return; }
    closeGlobalHome(); openRow(entry);
  };
  const onNewThread = (workspaceId: string, text: string) => { closeGlobalHome(); openDraft(workspaceId, text); };
  const onDelegateBot = (workspaceId: string, botId: string, text: string) => { closeGlobalHome(); openDraft(workspaceId, text, botId); };
  const defaultWorkspaceId = useMemo(
    () => state.boot.workspaces.find((ws) => ws.kind === "personal")?.id ?? state.boot.workspaces[0]?.id ?? null,
    [state.boot.workspaces]
  );
  const botsForWorkspace = useCallback(
    (workspaceId: string) => effectiveBots(state.boot.personalization.bots, workspaceId, state.boot.sharedBots)
      .map(({ bot }) => ({ id: bot.id, name: bot.name, avatar: bot.avatar })),
    [state.boot.personalization.bots, state.boot.sharedBots]
  );

  const triageCount = focus.visibleItems.length;
  const activityLabel = filter === "all" ? "Recent activity" : filters[filter].label;

  return <>
    <div role="group" aria-label="Filter thread activity" className="global-home-metrics grid grid-cols-2 gap-3">
      {(["all", "needsYou", "inProgress", "unread"] as const).map((key) => {
        const { label, icon: Icon, tone } = filters[key];
        const selected = activeTab === "activity" && filter === key;
        return <button key={key} type="button" aria-pressed={selected} aria-controls="global-threads"
          onClick={() => { setFilter(key); setLimit(pageSize); setActiveTab("activity"); }}
          className={cn("flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selected && "border-primary/60 bg-primary/5 ring-1 ring-primary/20")}>
          <span className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">{label}
            <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{state.loading && !groups.all.length ? "…" : groups[key].length}</span>
          </span>
          <span className={cn("grid size-8 place-items-center rounded-lg", tone)}><Icon aria-hidden="true" className="size-4" /></span>
        </button>;
      })}
    </div>
    <div className="global-home-columns grid items-start gap-4">
      <Tabs
        value={activeTab}
        onValueChange={(value) => { if (value === "triage" || value === "activity") setActiveTab(value); }}
        className="min-w-0 space-y-3"
      >
        <TabsList aria-label="Home feed" className="w-full justify-start rounded-lg bg-card p-1 sm:w-auto">
          <TabsTrigger value="triage" className="flex-1 justify-center rounded-md sm:flex-initial">
            <CircleCheck className="size-3.5" aria-hidden="true" />
            <span>{focus.enabled ? "Triage" : "Needs attention"}</span>
            {triageCount > 0 && (
              <span className="rounded-full bg-muted-foreground/15 px-1.5 py-0.5 text-[11px] font-medium tabular-nums leading-none">
                {triageCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="activity" className="flex-1 justify-center rounded-md sm:flex-initial">
            <Layers className="size-3.5" aria-hidden="true" />
            <span>{activityLabel}</span>
            {rows.length > 0 && (
              <span className="rounded-full bg-muted-foreground/15 px-1.5 py-0.5 text-[11px] font-medium tabular-nums leading-none">
                {rows.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="triage" forceMount>
          <FocusList
            focus={focus}
            names={names}
            now={now}
            defaultWorkspaceId={defaultWorkspaceId}
            botsForWorkspace={botsForWorkspace}
            onThread={onThread}
            onNewThread={onNewThread}
            onDelegateBot={onDelegateBot}
            onConnect={onConnect}
          />
        </TabsContent>
        <TabsContent value="activity" forceMount>
          <section id="global-threads" aria-labelledby="global-activity-heading" className="min-w-0 overflow-hidden rounded-xl border bg-card">
            <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <h2 id="global-activity-heading" className="text-sm font-semibold">{activityLabel}</h2>
              <div className="flex items-center gap-2">
                {filter !== "all" && (
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => { setFilter("all"); setLimit(pageSize); }}>
                    Show all
                  </Button>
                )}
                <span className="text-xs text-muted-foreground">All workspaces</span>
              </div>
            </header>
            {state.error && <div role="alert" className="flex items-center justify-between gap-2 p-4 text-sm">{state.error}<Button size="sm" variant="outline" onClick={refresh}>Retry</Button></div>}
            {!rows.length && !state.error && <p role="status" className="px-5 py-10 text-center text-sm text-muted-foreground">{state.loading ? "Loading threads…" : filters[filter].empty}</p>}
            {rows.slice(0, limit).map((row, index) => <WorkspaceHomeThreadRow key={row.key} row={row} computer={row.computer} now={now} order={index}
              workspaceName={row.workspaceName} providerLabel={row.providerLabel} onOpen={() => onThread(row, row.computer)} />)}
            {rows.length > limit && <Button variant="ghost" className="w-full rounded-none text-xs" onClick={() => setLimit(limit + pageSize)}>Show more ({rows.length - limit} remaining)</Button>}
          </section>
        </TabsContent>
      </Tabs>
      <aside className="min-w-0 space-y-4">
        {children}
        <HomeOrganizationCard now={now} />
        <div className="rounded-xl border bg-card p-4 [&_h2]:text-sm">
          <TodaySection agenda={agenda} onConnect={onConnect ?? null} />
        </div>
      </aside>
    </div>
  </>;
}
