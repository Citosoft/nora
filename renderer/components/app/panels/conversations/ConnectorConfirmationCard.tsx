import { useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import { useConnectorAuthAnswer } from "@/components/app/hooks/useConnectorAuthAnswer";
import type { ConnectorConfirmationCardProps } from "@/components/app/types/connectorAuthPrompts.types";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";
import { NativeApproval } from "./NativeApproval";
import { NativeQuestions } from "./NativeQuestions";

/**
 * A connector server asking the user to confirm an action or fill in a form before a thread's tool call goes ahead. Uses the same
 * approval and question controls as a runtime's own requests; a form also offers Decline and Cancel, which servers tell apart.
 */
export function ConnectorConfirmationCard({ prompt, confirmation, logo, onAnswer }: ConnectorConfirmationCardProps) {
  const { sending, error, send } = useConnectorAuthAnswer(onAnswer);
  const busy = sending !== null;
  const status = sending === "confirm" ? "responding" as const : "pending" as const;
  const { expiresAt } = confirmation;
  const request = confirmation.request;
  // Errors from these answers are shown by the approval and question controls themselves, which expect a rejected promise.
  const respond = useCallback((response: RequestResponse) => onAnswer({ kind: "confirm", promptId: prompt.id, response }), [onAnswer, prompt.id]);
  const approval = useMemo(() => request.kind === "approval" ? { ...request, status, expiresAt } : null, [request, status, expiresAt]);
  const question = useMemo(() => request.kind === "question" ? { ...request, status, expiresAt } : null, [request, status, expiresAt]);
  return <section className="space-y-3 rounded-lg border bg-card p-4 text-sm shadow-sm" aria-label={`${prompt.connectorName} confirmation`} aria-busy={busy}>
    <header className="flex items-start gap-3">
      <McpServerLogo logo={logo ?? prompt.logo} />
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs text-muted-foreground">{prompt.connectorName} asks you to confirm</p>
        <h2 dir="auto" className="max-h-28 overflow-y-auto whitespace-pre-wrap break-words font-medium">{request.title}</h2>
      </div>
    </header>
    {approval && <NativeApproval request={approval} disabled={busy} onRespond={respond} />}
    {question && <>
      <NativeQuestions request={question} disabled={busy} submitLabel="Accept" onRespond={respond} />
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send({ kind: "cancel", promptId: prompt.id })}>Cancel</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send({ kind: "decline", promptId: prompt.id })}>Decline</Button>
      </div>
    </>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </section>;
}
