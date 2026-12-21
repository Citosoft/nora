import { useMemo } from "react";
import { useBotsHome } from "./useBotsHome";
import { useInbox } from "./useInbox";
import { useThreadTime } from "./useThreadTime";
import { useUserDisplayName } from "./useUserDisplayName";
import { useWorkActions } from "./useWorkActions";
import { useWorkspaceLoops } from "./useWorkspaceLoops";
import { buildGreeting } from "@/components/app/logic/work-home/greeting";
import { buildNeedsYou, inboxItemsForWorkspace } from "@/components/app/logic/work-home/needsYou";
import { buildWorkingNow } from "@/components/app/logic/work-home/workingNow";
import type { WorkspaceHomeProps } from "@/components/app/types/workspace-home/home.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { WorkHomeModel } from "@/components/app/types/work-home/workHome.types";

/** Work Home for one workspace and its project, composed from the inbox, the workspace's threads, its workflows and the bot roster. */
export function useWorkHome(home: WorkspaceHomeProps, workspace: NativeWorkspace, projectId: string): WorkHomeModel {
  const { state } = useInbox();
  const actions = useWorkActions(workspace.id, projectId);
  const loops = useWorkspaceLoops(projectId);
  const bots = useBotsHome();
  const displayName = useUserDisplayName();
  const time = useThreadTime();
  const now = useMemo(() => new Date(time), [time]);
  const inboxItems = state.snapshot.items;
  const needsYou = useMemo(() => buildNeedsYou(inboxItemsForWorkspace(inboxItems, workspace.id), home.activity.needsYou, now.toISOString()),
    [inboxItems, workspace.id, home.activity.needsYou, now]);
  const working = useMemo(() => buildWorkingNow(home.activity.inProgress, loops.runs), [home.activity.inProgress, loops.runs]);
  const commandBar = useMemo(() => ({ bots: bots.items, definitions: loops.definitions }), [bots.items, loops.definitions]);
  return {
    greeting: buildGreeting(now, displayName),
    needsYou, working, commandBar,
    needsAiAccount: home.providerLabels.size === 0,
    actions,
    open: (entry) => { if (entry.kind === "thread") actions.openThread(entry.row); else actions.openTarget(entry.target); }
  };
}
