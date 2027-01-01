import type { ChatMenuProps } from "@/types/chatActions.types";
import { useChatMenu } from "@/hooks/useChatMenu";
import { OptionsMenu } from "@/components/common/OptionsMenu";
import { ChatActionDialogs } from "./ChatActionDialogs";

/** Rename and archive for an open chat, from its title. */
export function ChatMenu({ session, target, children }: ChatMenuProps) {
  const { menuFor, dialogs } = useChatMenu(session);
  return (
    <>
      <OptionsMenu label={`${target.conversation.title}. Rename or archive`} {...menuFor(target)}>{children}</OptionsMenu>
      <ChatActionDialogs {...dialogs} />
    </>
  );
}
