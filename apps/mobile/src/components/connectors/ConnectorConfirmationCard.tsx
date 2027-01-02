import type { ConnectorConfirmation } from "@shared/types/connectors/authPrompt.types";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";
import type { ConnectorPromptProps } from "@/types/connectors.types";
import { relativeTime } from "@/state/relativeTime";
import { useConnectorRequest } from "@/hooks/useConnectorRequest";
import { useNow } from "@/hooks/useNow";
import { ApprovalRequestCard } from "@/components/approvals/ApprovalRequestCard";
import { PromptCard } from "@/components/approvals/PromptCard";
import { QuestionRequestCard } from "@/components/approvals/QuestionRequestCard";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";

/** A service asking the user to confirm an action or fill in a form before an agent's call goes ahead. */
export function ConnectorConfirmationCard({ prompt, confirmation, fold, position }: ConnectorPromptProps & { confirmation: ConnectorConfirmation }) {
  const { sending, error, send } = useConnectorRequest();
  const now = useNow();
  const busy = sending !== null;
  const { request, expiresAt } = confirmation;
  const onDecide = (response: RequestResponse): void => void send({ kind: "answer", answer: { kind: "confirm", promptId: prompt.id, response } });
  return (
    <PromptCard icon={request.kind === "approval" ? "hand-left" : "chatbubble-ellipses"} title={request.title} fold={fold}
      summary={[position, prompt.connectorName, `Expires ${relativeTime(expiresAt, now)}`].filter(Boolean).join(" · ")}
      accessibilityLabel={`${prompt.connectorName} asks you to confirm: ${request.title}`}>
      {request.kind === "approval"
        ? <ApprovalRequestCard request={request} disabled={busy} busy={busy} onDecide={onDecide} />
        : <>
          <QuestionRequestCard request={request} disabled={busy} busy={busy} onDecide={onDecide} />
          <Button label="Decline" variant="ghost" compact disabled={busy} onPress={() => void send({ kind: "answer", answer: { kind: "decline", promptId: prompt.id } })} />
        </>}
      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
    </PromptCard>
  );
}
