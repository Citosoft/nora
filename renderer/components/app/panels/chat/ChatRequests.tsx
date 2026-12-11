import { useChatRequests } from "@/components/app/hooks/useChatRequests";
import { NativeRequest } from "@/components/app/panels/conversations/NativeRequest";
import { AttentionTrayRow } from "@/components/app/panels/threads/AttentionTrayRow";
import type { ChatRequestsProps } from "@/components/app/types/chatPanels.types";

/** Approvals and questions from the chat's work threads, answered right in the chat. */
export function ChatRequests({ conversationId, threadId }: ChatRequestsProps) {
  const { toasts, respond, open, dismiss } = useChatRequests(conversationId, threadId);
  if (!toasts.length) return null;
  const questions = toasts.filter((toast) => toast.request.kind === "question");
  const approvals = toasts.filter((toast) => toast.request.kind !== "question");
  return <div aria-label="Waiting for you" className="mt-4 space-y-3">
    {questions.map((toast) => <NativeRequest key={toast.request.id} request={toast.request} busy={false}
      onRespond={(response) => respond(toast, response)} />)}
    {approvals.length > 0 && <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-sm">
      {approvals.map((toast) => <AttentionTrayRow key={toast.request.id} toast={toast}
        onRespond={(response) => respond(toast, response)} onOpen={() => open(toast)} onDismiss={() => dismiss(toast)} />)}
    </ul>}
  </div>;
}
