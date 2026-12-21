import type { MailApproval, StoredConnector } from "@main/types/connectors/connectors.types";
import { connectorLogoForUrl } from "@shared/connectors/gallery";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorAuthPrompt } from "@shared/types/connectors/authPrompt.types";
import type { ConnectorAuthPromptBroker, ConnectorAuthPromptBrokerOptions, ConnectorAuthPromptOutcome } from "@main/types/connectors/authPrompt.types";

export function requestConnectorSignIn(prompts: Pick<ConnectorAuthPromptBroker, "ask">,
  connector: Pick<Connector, "id" | "name" | "serverName" | "url" | "logo">, conversationIds: readonly string[], signal: AbortSignal) {
  const logo = connector.logo ?? connectorLogoForUrl(connector.url);
  return prompts.ask({
    conversationIds, connectorId: connector.id, connectorName: connector.name, serverName: connector.serverName,
    message: `Choose Authorize to sign in to ${connector.name} in your browser.`,
    ...(logo ? { logo } : {})
  }, signal);
}

export function mailApproval(prompts: ConnectorAuthPromptBroker | undefined, connector: StoredConnector,
  conversationIds: readonly string[]): MailApproval | undefined {
  if (!prompts || !conversationIds.length) return;
  return async (mailDraft, signal) => {
    const outcome = await prompts.ask({ conversationIds, connectorId: connector.id, connectorName: connector.name,
      serverName: connector.serverName, mailDraft }, signal);
    return outcome.kind === "send-email";
  };
}

/**
 * Holds connector prompts a gateway tool call is waiting on. Nothing is persisted; a prompt ends when the user
 * approves, declines, the wait lapses, or the runtime abandons the call.
 */
export function createConnectorAuthPrompts({ nextId, now, timeoutMs, onChanged }: ConnectorAuthPromptBrokerOptions): ConnectorAuthPromptBroker {
  const open = new Map<string, { prompt: ConnectorAuthPrompt; waiters: Array<(outcome: ConnectorAuthPromptOutcome) => void>; settle(outcome: ConnectorAuthPromptOutcome): void }>();
  const pending = (): ConnectorAuthPrompt[] => [...open.values()].map((entry) => entry.prompt);

  return {
    pending,
    get: (id) => open.get(id)?.prompt,
    ask(draft, signal) {
      if (signal.aborted) return Promise.resolve({ kind: "unanswered" });
      for (const entry of open.values()) {
        // OAuth callers can share a sign-in. Every outgoing email needs its own decision.
        if (draft.mailDraft || entry.prompt.mailDraft || entry.prompt.connectorId !== draft.connectorId) continue;
        return new Promise((resolve) => {
          if (signal.aborted) { resolve({ kind: "unanswered" }); return; }
          const onAbort = (): void => resolve({ kind: "unanswered" });
          signal.addEventListener("abort", onAbort, { once: true });
          entry.waiters.push((outcome) => { signal.removeEventListener("abort", onAbort); resolve(outcome); });
        });
      }
      return new Promise((resolve) => {
        const prompt: ConnectorAuthPrompt = {
          id: nextId(),
          conversationIds: [...draft.conversationIds],
          connectorId: draft.connectorId,
          connectorName: draft.connectorName,
          serverName: draft.serverName,
          createdAt: now(),
          ...(draft.mailDraft ? { mailDraft: draft.mailDraft } : {}),
          ...(draft.logo ? { logo: draft.logo } : {}),
          ...(draft.message ? { message: draft.message } : {})
        };
        const waiters: Array<(outcome: ConnectorAuthPromptOutcome) => void> = [resolve];
        const lapse = (): void => open.get(prompt.id)?.settle({ kind: "unanswered" });
        const timer = setTimeout(lapse, timeoutMs);
        const entry = {
          prompt,
          waiters,
          settle(outcome: ConnectorAuthPromptOutcome) {
            clearTimeout(timer);
            signal.removeEventListener("abort", lapse);
            open.delete(prompt.id);
            onChanged(pending());
            for (const waiter of waiters) waiter(outcome);
          }
        };
        open.set(prompt.id, entry);
        signal.addEventListener("abort", lapse, { once: true });
        onChanged(pending());
      });
    },
    signedIn(connectorId) {
      for (const entry of [...open.values()]) {
        if (!entry.prompt.mailDraft && entry.prompt.connectorId === connectorId) entry.settle({ kind: "signed-in" });
      }
    },
    settle(id, outcome) {
      const entry = open.get(id);
      if (!entry || (outcome.kind === "send-email" && !entry.prompt.mailDraft)) return;
      if (outcome.kind === "signed-in" && entry.prompt.mailDraft) return;
      entry.settle(outcome);
    }
  };
}
