import { useWorkHome } from "@/components/app/hooks/useWorkHome";
import { useInboxActions } from "@/components/app/hooks/useInboxActions";
import { useOpenProviderSettings } from "@/components/app/hooks/useOpenProviderSettings";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { Button } from "@/components/ui/button";
import { WorkspaceHomeStarters } from "../WorkspaceHomeStarters";
import { WorkspaceHomeThreadSection } from "../WorkspaceHomeThreadSection";
import { HomeWidgetsSection } from "./HomeWidgetsSection";
import { MyAppsSection } from "./MyAppsSection";
import { NeedsYouSection } from "./NeedsYouSection";
import { RecentDocumentsSection } from "./RecentDocumentsSection";
import { WorkCommandBar } from "./WorkCommandBar";
import { WorkingNowSection } from "./WorkingNowSection";
import { withoutHomeWidget } from "@/components/app/logic/work-home/widgets";
import type { WorkHomeBodyProps } from "@/components/app/types/work-home/workHomeView.types";

/** The Work landing: a greeting and command bar, then what needs the user, what is running, and today's schedule and apps. */
export function WorkHomeBody({ home, workspace, projectId }: WorkHomeBodyProps) {
  const model = useWorkHome(home, workspace, projectId);
  const { actions } = useInboxActions();
  const openProviders = useOpenProviderSettings();
  const now = useThreadTime();
  const { preferences, setPreferences } = useWorkspaceNavigation();
  const quiet = !model.needsYou.cards.length && !model.needsYou.approvals.length && !home.requests.toasts.length && !model.working.length;
  return <section aria-label="Home" className="workspace-home min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{model.greeting}</h1>
        {model.needsAiAccount && openProviders && <Button variant="outline" onClick={openProviders}>Connect an AI account</Button>}
        <WorkCommandBar context={model.commandBar} onAsk={model.actions.ask} onAskBot={model.actions.askBot} onRunAutomation={model.actions.runAutomation} />
        {quiet && <WorkspaceHomeStarters onStart={model.actions.ask} />}
      </header>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-8">
          {home.error && <div role="alert" className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"><span>{home.error}</span><Button size="sm" variant="outline" onClick={home.onRetry}>Retry</Button></div>}
          <NeedsYouSection needsYou={model.needsYou} requests={home.requests} actions={actions} now={now} onOpen={model.open}
            onOpenInbox={() => model.open({ kind: "inbox", target: { kind: "inbox" } })} />
          <WorkingNowSection rows={model.working} now={now} onOpen={model.open} />
          <HomeWidgetsSection widgets={preferences.homeWidgets} onOpenApp={model.actions.openApp}
            onRemove={(widget) => setPreferences((current) => ({ ...current, homeWidgets: withoutHomeWidget(current.homeWidgets, widget) }))} />
          <RecentDocumentsSection projectId={projectId} now={now} onOpen={model.actions.openDocument} />
          <WorkspaceHomeThreadSection id="recent" title="Pick up where you left off" rows={home.activity.recent} providerLabels={home.providerLabels} now={now} onOpenThread={home.onOpenThread} />
        </div>
        <aside className="min-w-0 space-y-6 rounded-xl border bg-card p-5">
          <MyAppsSection onOpenApp={model.actions.openApp} />
        </aside>
      </div>
    </div>
  </section>;
}
