import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { memo } from "react";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { ChatMessage } from "./ChatMessage";
import type { ChatTranscriptProps } from "@/components/app/types/chatPanels.types";

export const ChatTranscript = memo(function ChatTranscript({ entries, workThreads, onOpenThread, onBranch, onQuickReply, onLinkClick, mentions }: ChatTranscriptProps) {
  const remoteHost = useRemoteHost();
  const connectors = useNoraConnectors(!remoteHost && entries.some(entry => entry.kind === "message" && !!entry.offers));
  const lastMessageId = entries.filter((entry) => entry.kind === "message").at(-1)?.id ?? null;
  return <div className="text-[14px]">{entries.map((entry) => {
    if (entry.kind === "message") return <ChatMessage connectors={remoteHost ? null : connectors} key={entry.id} entry={entry}
      workThread={entry.workThreadId ? workThreads.get(entry.workThreadId) ?? null : null}
      onOpenThread={onOpenThread} onBranch={onBranch}
      onQuickReply={entry.id === lastMessageId ? onQuickReply : undefined}
      mentions={mentions} onLinkClick={onLinkClick} />;
    const threadId = entry.workThreadId;
    const author = threadId ? workThreads.get(threadId)?.author : null;
    return <p key={entry.id} role="status" className="my-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
      {author && <BotAvatar avatar={author.avatar} size={18} />}
      {threadId ? <button type="button" className="rounded hover:text-foreground focus-visible:outline focus-visible:outline-ring"
        onClick={() => onOpenThread(threadId)}>{entry.text}</button> : entry.text}
    </p>;
  })}</div>;
});
