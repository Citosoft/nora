import { GROUP_MEMBERS_MIN } from "@shared/bots/contracts";
import { THIS_COMPUTER_ID } from "@/components/app/logic/bot-list/view";
import type { BotListModel } from "@/components/app/types/botList.types";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import { useBotListActions } from "./useBotListActions";
import { useBotListComputers } from "./useBotListComputers";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";

/**
 * Every device's bots with the saved view and what can be done with them, for the Bots sidebar and the Bots home.
 * New bots and groups go on the device chosen (`remote`, or this one) unless a device's own section is used.
 */
export function useBotList(workspaceId: string | null, remote: RemoteHost | null): BotListModel {
  const { preferences: { botList: view }, setPreferences } = useWorkspaceNavigation();
  const computers = useBotListComputers(workspaceId, view.workspaces);
  const { actions, error, dialog, dialogHost, openDialog, closeDialog, workspaceOn, enter, threadsOf } = useBotListActions(workspaceId);
  const chosen = computers.find(({ computer }) => computer.id === (remote?.runtime.runtimeId ?? THIS_COMPUTER_ID));
  const chosenId = chosen?.computer.id ?? THIS_COMPUTER_ID;
  const groupWorkspaceId = workspaceOn(chosenId);
  const members = chosen?.bots.filter(({ item, home }) => item.origin !== "built-in" && (!home || home.id === groupWorkspaceId)).length ?? 0;
  return {
    computers, view, actions, error,
    onViewChange: (change) => setPreferences((current) => ({ ...current, botList: { ...current.botList, ...change } })),
    newBot: (template = null) => openDialog({ kind: "new-bot", computerId: chosenId, workspaceId: groupWorkspaceId, template, moved: null }),
    newGroup: chosen?.computer.online && groupWorkspaceId && members >= GROUP_MEMBERS_MIN
      ? () => openDialog({ kind: "new-group", computerId: chosenId, workspaceId: groupWorkspaceId }) : undefined,
    dialogs: {
      dialog, host: dialogHost, onClose: closeDialog,
      onEnter: () => { if (dialog) enter(dialog.computerId, dialog.workspaceId); },
      onMoveNewBot: (runtimeId, moved) => {
        const computerId = runtimeId ?? THIS_COMPUTER_ID;
        if (dialog?.kind === "new-bot") openDialog({ kind: "new-bot", computerId, workspaceId: workspaceOn(computerId), template: dialog.template, moved });
      },
      onCreateGroup: (group) => {
        closeDialog();
        if (!dialog?.workspaceId) return;
        enter(dialog.computerId, dialog.workspaceId);
        threadsOf(dialog.computerId)?.openDraft({ workspaceId: dialog.workspaceId, group });
      }
    }
  };
}
