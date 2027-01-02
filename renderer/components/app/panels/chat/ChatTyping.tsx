import { useNativeConversation } from "@/components/app/hooks/useNativeConversation";
import { useNativeConversationPorts } from "@/components/app/hooks/useNativeConversationPorts";
import { chatActivityLabel } from "@shared/conversations/chatActivity";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { isNoraChat } from "@shared/bots/noraChat";
import { SpeakerAvatar } from "@/components/app/shared/SpeakerAvatar";
import type { ChatTypingProps } from "@/components/app/types/chatPanels.types";

export function ChatTyping({ bot: { botId, name, avatar }, thread, view }: ChatTypingProps) {
  const { client, visible } = useNativeConversationPorts();
  const waiting = thread?.waiting;
  const { view: live } = useNativeConversation({
    client, activityOnly: true,
    conversationId: visible && view === undefined && !waiting ? thread?.id ?? null : null
  });
  const work = view ?? live;
  const activity = work && chatActivityLabel(work.header.activeRuns[0], work.items);
  const text = waiting ? `${name} is waiting for you`
    : activity ?? "Working…";
  return <div role="status" aria-live="polite" className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
    {!waiting && isNoraChat(botId)
      ? <NoraGlyph className="size-8 p-1" animated={visible} />
      : <SpeakerAvatar botId={botId} avatar={avatar} state={waiting ? "waiting" : "working"} size={32} className="shrink-0" />}
    <span className={waiting ? undefined : "text-shimmer"}>{!waiting && <span className="sr-only">{name} </span>}{text}</span>
  </div>;
}
