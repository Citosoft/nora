import { randomUUID } from "node:crypto";
import type { BrowserPauseMode, BrowserPausePrompt } from "@shared/ipc/types/computerUseGateway.types";

export type BrowserPauseOutcome =
  | { kind: "resumed"; userInput?: string }
  | { kind: "cancelled" }
  | { kind: "unanswered" };

export interface BrowserPausePromptBroker {
  pending(): BrowserPausePrompt[];
  ask(
    draft: {
      conversationIds: readonly string[];
      pageId: string;
      webContentsId?: number;
      mode: BrowserPauseMode;
      reason: string;
      inputLabel?: string;
      placeholder?: string;
      secret?: boolean;
    },
    signal: AbortSignal
  ): Promise<BrowserPauseOutcome>;
  settle(id: string, outcome: BrowserPauseOutcome): boolean;
}

export function createBrowserPausePrompts(options: {
  timeoutMs?: number;
  onChanged?: (prompts: BrowserPausePrompt[]) => void;
} = {}): BrowserPausePromptBroker {
  const timeoutMs = options.timeoutMs ?? 10 * 60_000;
  const open = new Map<string, { prompt: BrowserPausePrompt; settle(outcome: BrowserPauseOutcome): void }>();
  const pending = (): BrowserPausePrompt[] => [...open.values()].map((entry) => entry.prompt);

  return {
    pending,
    ask(draft, signal) {
      if (signal.aborted) return Promise.resolve({ kind: "unanswered" });
      return new Promise<BrowserPauseOutcome>((resolve) => {
        const prompt: BrowserPausePrompt = {
          id: randomUUID(),
          conversationIds: [...draft.conversationIds],
          pageId: draft.pageId,
          ...(draft.webContentsId !== undefined ? { webContentsId: draft.webContentsId } : {}),
          mode: draft.mode,
          reason: draft.reason,
          ...(draft.inputLabel ? { inputLabel: draft.inputLabel } : {}),
          ...(draft.placeholder ? { placeholder: draft.placeholder } : {}),
          ...(draft.secret ? { secret: true } : {}),
          createdAt: new Date().toISOString()
        };
        const lapse = (): void => { open.get(prompt.id)?.settle({ kind: "unanswered" }); };
        const timer = setTimeout(lapse, timeoutMs);
        const entry = {
          prompt,
          settle(outcome: BrowserPauseOutcome) {
            clearTimeout(timer);
            signal.removeEventListener("abort", lapse);
            open.delete(prompt.id);
            options.onChanged?.(pending());
            resolve(outcome);
          }
        };
        open.set(prompt.id, entry);
        signal.addEventListener("abort", lapse, { once: true });
        options.onChanged?.(pending());
      });
    },
    settle(id, outcome) {
      const entry = open.get(id);
      if (!entry) return false;
      entry.settle(outcome);
      return true;
    }
  };
}
