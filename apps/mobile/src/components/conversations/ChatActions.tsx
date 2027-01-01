import type { ChatActionsProps } from "@/types/chatActions.types";
import { useChatMenu } from "@/hooks/useChatMenu";
import { ActionSheet } from "@/components/common/ActionSheet";
import { ChatActionDialogs } from "./ChatActionDialogs";

/** Rename and archive for whichever chat was long-pressed in a list. */
export function ChatActions({ session, target, onClose }: ChatActionsProps) {
  const { menuFor, dialogs } = useChatMenu(session);
  const menu = target ? menuFor(target) : { options: [] };
  return (
    <>
      <ActionSheet visible={target !== null} {...menu} onClose={onClose} />
      <ChatActionDialogs {...dialogs} />
    </>
  );
}
