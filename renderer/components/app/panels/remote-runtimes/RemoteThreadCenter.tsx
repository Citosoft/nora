import { MonitorX } from "lucide-react";
import { useRemoteBench } from "@/components/app/hooks/useRemoteBench";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceComputer } from "@/components/app/hooks/useWorkspaceComputer";
import { remoteHostStatus } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteThreadCenterProps } from "@/components/app/types/remoteRuntimes.types";
import { RemoteToolCenter } from "@/components/app/panels/remote-workbench/RemoteToolCenter";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import { BotsHome } from "../bots/BotsHome";
import { RoutineCalendarPage } from "../bots/routine-calendar/RoutineCalendarPage";
import { ThreadWorkspaceCenter } from "../threads/ThreadWorkspaceCenter";
import { RemoteThreadScope } from "./RemoteThreadScope";
import { RemoteThreadTabs } from "./RemoteThreadTabs";

/** The ordinary thread center and title bar tabs, reading another computer's threads, with its files and terminals in front while one is open. */
export function RemoteThreadCenter({ host, content, mode }: RemoteThreadCenterProps) {
  const status = remoteHostStatus(host);
  const { features } = useWorkspaceComputer();
  const remote = useRemoteBench(host);
  const open = remote?.bench.tool ?? null;
  const tool = open && features.tools.includes(open) ? open : null;
  const { preferences } = useWorkspaceNavigation();
  const { layout } = useThreadWorkspaceSnapshot(content.threads);
  const botsHome = mode === "bots" && !layout.activeId;
  return <div className="flex h-full min-h-0 flex-col">
    {status && <div role="status" className="flex shrink-0 items-center gap-2 border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
      <MonitorX className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1"><span className="font-medium text-foreground">{host.runtime.name}: {status.label}</span> {status.detail} {host.runtime.connection.status === "offline" && "Nora keeps trying to reconnect."}</p>
    </div>}
    <SessionTabStack>
      <SessionTabPane visible={!tool && !botsHome}>
        <RemoteThreadScope host={host} content={content}>
          {!tool && <RemoteThreadTabs host={host} mode={mode} />}
          <ThreadWorkspaceCenter remoteMode={mode} />
        </RemoteThreadScope>
      </SessionTabPane>
      {botsHome && <SessionTabPane visible={!tool}>{preferences.botsHome === "routines" ? <RoutineCalendarPage /> : <BotsHome remote={host} />}</SessionTabPane>}
      {remote && tool && <SessionTabPane visible key={remote.workspaceId}><RemoteToolCenter host={host} remote={remote} tool={tool} /></SessionTabPane>}
    </SessionTabStack>
  </div>;
}
