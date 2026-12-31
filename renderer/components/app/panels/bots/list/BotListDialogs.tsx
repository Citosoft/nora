import { useEffect } from "react";
import { effectiveBots, knownBotIds } from "@shared/bots/catalog";
import { BotInfoProvider } from "@/components/app/context/botInfoContext";
import { useBotInfo } from "@/components/app/hooks/useBotInfo";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { NewGroupDialog } from "@/components/app/panels/bots/NewGroupDialog";
import { RemoteThreadScope } from "@/components/app/panels/remote-runtimes/RemoteThreadScope";
import { BotEditorDialog } from "@/components/app/panels/settings/bots/BotEditorDialog";
import type { BotListDialogBodyProps, BotListDialogsProps, OpenBotActionProps } from "@/components/app/types/botList.types";

/** Opens a bot's panel, editor or delete confirmation in the provider around it. */
function OpenBotAction({ action, botId }: OpenBotActionProps) {
  const actions = useBotInfo();
  useEffect(() => { actions?.[action](botId); }, [actions, action, botId]);
  return null;
}

function BotListDialogBody({ dialog, onEnter, onCreateGroup, onMoveNewBot, onClose }: BotListDialogBodyProps) {
  const { boot: { workspaces, personalization, sharedBots } } = useNativeRuntimePorts();
  const workspace = workspaces.find(({ id }) => id === dialog.workspaceId) ?? null;
  switch (dialog.kind) {
    case "new-bot": return <BotEditorDialog target={null} template={dialog.template} workspace={workspace} defaultScope={{ kind: "global" }}
      takenIds={knownBotIds(personalization.bots, dialog.workspaceId, sharedBots)} device={{ moved: dialog.moved, onChange: onMoveNewBot }} onClose={onClose} />;
    case "new-group": return <NewGroupDialog bots={effectiveBots(personalization.bots, dialog.workspaceId, sharedBots)} workspaceName={workspace?.name ?? null} onClose={onClose} onCreate={onCreateGroup} />;
    case "show": case "edit": case "remove":
      return <BotInfoProvider workspaceId={dialog.workspaceId} onNavigate={onEnter}><OpenBotAction action={dialog.kind} botId={dialog.botId} /></BotInfoProvider>;
  }
}

/** The list's dialogs, each run against the computer whose bot it is about. */
export function BotListDialogs({ dialog, host, ...props }: BotListDialogsProps) {
  if (!dialog) return null;
  const body = <BotListDialogBody key={dialog.key} dialog={dialog} {...props} />;
  if (!host) return body;
  return host.content && <RemoteThreadScope key={host.runtime.runtimeId} host={host} content={host.content}>{body}</RemoteThreadScope>;
}
