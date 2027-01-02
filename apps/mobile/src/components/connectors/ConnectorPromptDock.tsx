import { useState } from "react";
import type { ConnectorPromptProps } from "@/types/connectors.types";
import { promptsFor } from "@/state/connectors";
import { useConnectors } from "@/hooks/useConnectors";
import { PromptDock } from "@/components/approvals/PromptDock";
import { ConnectorAuthCard } from "./ConnectorAuthCard";
import { ConnectorConfirmationCard } from "./ConnectorConfirmationCard";
import { MailDraftCard } from "./MailDraftCard";

/** What connectors are waiting on in this chat, pinned above the message field and asked one at a time. */
export function ConnectorPromptDock({ conversationId }: { conversationId: string }) {
  const prompts = promptsFor(useConnectors().state, conversationId);
  const [foldedId, setFoldedId] = useState<string | null>(null);
  const prompt = prompts[0];
  if (!prompt) return null;
  const folded = prompt.id === foldedId;
  const card: ConnectorPromptProps = { prompt, position: prompts.length > 1 ? `1 of ${prompts.length}` : null,
    fold: { folded, docked: true, onToggle: () => setFoldedId(folded ? null : prompt.id) } };
  return (
    <PromptDock>
      {prompt.mailDraft ? <MailDraftCard key={prompt.id} {...card} draft={prompt.mailDraft} />
        : prompt.confirmation ? <ConnectorConfirmationCard key={prompt.id} {...card} confirmation={prompt.confirmation} />
          : <ConnectorAuthCard key={prompt.id} {...card} />}
    </PromptDock>
  );
}
