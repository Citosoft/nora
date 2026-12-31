import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { NativeRequest } from "@/components/app/panels/conversations/NativeRequest";
import { AttentionTrayRow } from "@/components/app/panels/threads/AttentionTrayRow";
import type { AttentionToastsState } from "@/components/app/types/attentionToasts.types";

/** Approvals and questions from the chat's work threads, answered right in the chat. */
export function ChatRequests({ toasts, respond, open, dismiss }: AttentionToastsState) {
  if (!toasts.length) return null;
  const questions = toasts.filter((toast) => toast.request.kind === "question");
  const approvals = toasts.filter((toast) => toast.request.kind !== "question");
  return <div aria-label="Waiting for you" className="mt-4 space-y-3">
    {questions.map((toast) => <div key={toast.request.id} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        {toast.conversation.bot && <BotAvatar avatar={toast.conversation.bot.avatar} size={22} />}
        <span className="truncate">{toast.notice.who}</span>
      </div>
      <NativeRequest request={toast.request} busy={false} onRespond={(response) => respond(toast, response)} />
    </div>)}
    {approvals.length > 0 && <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-sm">
      {approvals.map((toast) => <AttentionTrayRow key={toast.request.id} toast={toast}
        onRespond={(response) => respond(toast, response)} onOpen={() => open(toast)} onDismiss={() => dismiss(toast)} />)}
    </ul>}
  </div>;
}
