import type { ComputerUseAuthPrompt } from "@shared/types/computer-use/computerUse.types";
import type {
  ComputerUseAuthPromptBroker,
  ComputerUseAuthPromptBrokerOptions,
  ComputerUseAuthPromptOutcome
} from "@main/types/computer-use/driver.types";

/**
 * Holds pending per-window authorization prompts while a desktop computer-use MCP tool call waits for user approval.
 * Prompts live in memory only and settle when the user allows, declines, the timeout lapses, or the turn aborts.
 */
export function createComputerUseAuthPrompts({
  nextId,
  now,
  timeoutMs,
  onChanged
}: ComputerUseAuthPromptBrokerOptions): ComputerUseAuthPromptBroker {
  const open = new Map<
    string,
    {
      prompt: ComputerUseAuthPrompt;
      waiters: Array<(outcome: ComputerUseAuthPromptOutcome) => void>;
      settle(outcome: ComputerUseAuthPromptOutcome): void;
    }
  >();

  const pending = (): ComputerUseAuthPrompt[] => [...open.values()].map((entry) => entry.prompt);

  return {
    pending,
    get: (id) => open.get(id)?.prompt,
    ask(draft, signal) {
      if (signal.aborted) return Promise.resolve({ kind: "unanswered" });
      const primaryConversationId = draft.conversationIds[0];
      for (const entry of open.values()) {
        if (entry.prompt.windowId === draft.windowId && entry.prompt.conversationIds[0] === primaryConversationId) {
          return new Promise((resolve) => {
            if (signal.aborted) {
              resolve({ kind: "unanswered" });
              return;
            }
            const onAbort = (): void => resolve({ kind: "unanswered" });
            signal.addEventListener("abort", onAbort, { once: true });
            entry.waiters.push((outcome) => {
              signal.removeEventListener("abort", onAbort);
              resolve(outcome);
            });
          });
        }
      }

      return new Promise((resolve) => {
        const prompt: ComputerUseAuthPrompt = {
          id: nextId(),
          conversationIds: [...draft.conversationIds],
          windowId: draft.windowId,
          appName: draft.appName,
          windowTitle: draft.windowTitle,
          action: draft.action,
          ...(draft.reason ? { reason: draft.reason } : {}),
          createdAt: now()
        };
        const waiters: Array<(outcome: ComputerUseAuthPromptOutcome) => void> = [resolve];
        const lapse = (): void => open.get(prompt.id)?.settle({ kind: "unanswered" });
        const timer = setTimeout(lapse, timeoutMs);
        const entry = {
          prompt,
          waiters,
          settle(outcome: ComputerUseAuthPromptOutcome) {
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
    settle(id, outcome) {
      open.get(id)?.settle(outcome);
    }
  };
}
