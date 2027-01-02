import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { chatTurnStatus } from "@/state/chatWork";
import { useChatWork } from "@/hooks/useChatWork";
import { TurnStatus } from "./TurnStatus";

/** A bot answers from a thread of its own, so its chat says what is happening there. */
export function ChatTurnStatus({ runtime, view }: { runtime: ConnectedRuntime; view: ConversationView }) {
  const work = useChatWork(runtime, view);
  return <TurnStatus view={view} status={chatTurnStatus(view, work.thread, work.view)} />;
}
