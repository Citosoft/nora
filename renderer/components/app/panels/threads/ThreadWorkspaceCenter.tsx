import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useActiveRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { RemoteComputerBadge } from "../remote-runtimes/RemoteComputerBadge";
import { useExperience } from "@/components/app/hooks/useExperience";
import { WorkHome } from "../workspace-home/work-home/WorkHome";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { useWorkspaceHome } from "@/components/app/hooks/useWorkspaceHome";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { remoteWorkspaceLocation } from "@/components/app/logic/remoteWorkspace";
import { RemoteWorkspaceHome } from "../workspace-home/RemoteWorkspaceHome";
import { WorkspaceHome } from "../workspace-home/WorkspaceHome";
import { WorkspaceHomeBranchStatus } from "../workspace-home/WorkspaceHomeBranchStatus";
import { WorkspaceHomeCommands } from "../workspace-home/WorkspaceHomeCommands";
import { WorkspaceHomeTasks } from "../workspace-home/WorkspaceHomeTasks";
import { SessionTabPane, SessionTabStack } from "../SessionTabStack";
import { ThreadViewContent } from "./ThreadViewContent";
import { useContext } from "react";
import { MAX_MOUNTED_THREAD_PANES } from "@/components/app/constants/mountedThreadPanes";
import { useRecentlyActiveIds } from "@/components/app/hooks/useRecentlyActiveIds";
import { WorkspaceNavigationContext } from "@/components/app/context/workspaceNavigationContext";
import { BotsHome } from "../bots/BotsHome";
import { RoutineCalendarPage } from "../bots/routine-calendar/RoutineCalendarPage";
import { AttentionTray } from "./AttentionTray";
import { InboxPage } from "../inbox/InboxPage";
import { AppsCenter } from "../apps/AppsCenter";
import { AppBuilderView } from "../apps/AppBuilderView";
import type { ThreadWorkspaceCenterProps } from "@/components/app/types/thread-workspace/ports.types";
import type { BotsHomeTabsProps } from "@/components/app/types/routineCalendar.types";
import type { SidebarModeHomeProps } from "@/components/app/types/workspaceNavigation.types";

function WorkspaceHomeSurface() {
  const home = useWorkspaceHome();
  const remote = useRemoteHost();
  const projectId = !remote && home.workspace && home.workspace.kind !== "personal" ? home.workspace.id : null;
  // Another computer's Personal is already titled with the computer's name.
  const remoteBadge = remote && home.workspace?.kind !== "personal" ? <RemoteComputerBadge name={remote.name} /> : null;
  return <WorkspaceHome {...home}
    branchStatus={remote ? remoteBadge : home.workspace ? <WorkspaceHomeBranchStatus key={home.workspace.id} workspace={home.workspace} /> : null}
    commands={projectId ? <WorkspaceHomeCommands key={projectId} projectId={projectId} /> : null}
    tasks={projectId ? <WorkspaceHomeTasks key={projectId} projectId={projectId} /> : null} />;
}

function ThreadsHome() {
  const experience = useExperience();
  const remote = useRemoteHost();
  const project = useCanonicalAppSnapshot()?.project;
  // The open project is this computer's, and another computer's copy of it has the same ID.
  if (remote) return <WorkspaceHomeSurface />;
  const location = remoteWorkspaceLocation(project);
  if (project && location) return <RemoteWorkspaceHome project={project} location={location} />;
  return experience === "work" ? <WorkHome /> : <WorkspaceHomeSurface />;
}

/** Not mounted while another computer is on screen: this center is only hidden then, so its popovers would stay open over the other one. */
function OwnBotsHome({ page }: BotsHomeTabsProps) {
  if (useActiveRemoteHost()) return null;
  return page === "routines" ? <RoutineCalendarPage /> : <BotsHome remote={null} />;
}

function SidebarModeHome({ mode, botsHome }: SidebarModeHomeProps) {
  switch (mode) {
    case "inbox": return <InboxPage />;
    case "apps": return <AppsCenter />;
    case "threads": return <ThreadsHome />;
    case "bots": return <OwnBotsHome page={botsHome} />;
    // The Mobile page covers the sidebar and center from the workspace view, so the center stays empty beneath it.
    case "mobile": return null;
  }
}

export function ThreadWorkspaceCenter({ remoteMode }: ThreadWorkspaceCenterProps) {
  const { state } = useThreadCenterPorts();
  const remote = useRemoteHost();
  // With no thread open, the center shows the home for the sidebar's mode.
  const preferences = useContext(WorkspaceNavigationContext)?.preferences;
  const mode = remoteMode ?? preferences?.sidebarMode ?? "threads";
  const retainedIds = useRecentlyActiveIds(state.layout.activeId, MAX_MOUNTED_THREAD_PANES);
  const open = new Set(state.layout.openIds);
  // Recently used views stay mounted across workspace switches (inactive panes are inert); older ones are released
  // so many open threads do not each hold a full transcript tree. Drafts live in the thread store, not the pane.
  const documents = state.layout.documents.filter((entry) => open.has(entry.id));
  const homeWorkspaceId = !state.layout.activeId && mode === "threads" ? state.layout.focusedWorkspaceId : null;
  return <SessionTabStack>
    {documents.map((document) => <SessionTabPane deferMount key={document.id} visible={state.layout.activeId === document.id} retained={retainedIds.has(document.id)}>
      {document.source?.kind === "app" && !remote ? <AppBuilderView documentId={document.id} /> : <ThreadViewContent documentId={document.id} />}</SessionTabPane>)}
    {/* The Bots home covers every computer, so for another one `RemoteThreadCenter` shows it outside that computer's scope. */}
    {!state.layout.activeId && !(remote && mode === "bots") && <SidebarModeHome mode={mode} botsHome={preferences?.botsHome ?? "bots"} />}
    {/* Waiting requests are this computer's. The Inbox page lists the same ones, so the tray steps aside while it is on screen. */}
    {!remote && !(mode === "inbox" && !state.layout.activeId) && <AttentionTray excludedWorkspaceId={homeWorkspaceId} />}
  </SessionTabStack>;
}
