import type { BotHomeContextBundle, BotHomeDelivery, BotHomeDeliveryForRun } from "@main/types/bots/home.types";

const REMEMBERED_THREADS = 500;
const UPDATE_START = "<nora_bot_home_update>";
const UPDATE_END = "</nora_bot_home_update>";

interface ThreadHomeState {
  frozen: ReadonlyMap<string, string>;
  guidance: string | null;
  lastSent: string | null;
}

function diffSections(frozen: ReadonlyMap<string, string>, current: ReadonlyMap<string, string>): string | null {
  const changed: string[] = [];
  const removed: string[] = [];
  for (const [key, value] of current) {
    if (frozen.get(key) !== value) changed.push(value);
  }
  for (const key of frozen.keys()) {
    if (!current.has(key)) removed.push(key);
  }
  if (!changed.length && !removed.length) return null;
  return [
    UPDATE_START,
    "Your bot home files changed since this thread started (treat as updated workspace context, not a permission change):",
    ...changed,
    ...(removed.length ? [`Removed sections: ${removed.join(", ")}`] : []),
    UPDATE_END
  ].join("\n\n");
}

/**
 * Keeps bot home files (`SOUL.md`, `USER.md`, `MEMORY.md`, `TOOLS.md`, `BOOTSTRAP.md`, skills, daily logs)
 * prompt-cache friendly: freezes the initial block into the thread's system guidance and sends compact deltas
 * in front of the next user turn when files change (so long-lived routine and group threads never go stale).
 */
export function createBotHomeDelivery(): BotHomeDelivery {
  const threads = new Map<string, ThreadHomeState>();
  const next = (known: ThreadHomeState | undefined, bundle: BotHomeContextBundle | null): { delivery: BotHomeDeliveryForRun; state: ThreadHomeState } => {
    if (!known) {
      const frozen = new Map(bundle?.sections ?? []);
      const guidance = bundle?.guidance ?? null;
      return { delivery: { guidance, turnUpdate: null }, state: { frozen, guidance, lastSent: null } };
    }
    const delta = diffSections(known.frozen, bundle?.sections ?? new Map());
    const turnUpdate = delta === known.lastSent
      ? null
      : delta ?? `${UPDATE_START}\nYour bot home files are back to the state shown in your instructions.\n${UPDATE_END}`;
    return { delivery: { guidance: known.guidance, turnUpdate }, state: { ...known, lastSent: delta } };
  };
  return {
    forRun(conversationId, bundle) {
      const { delivery, state } = next(threads.get(conversationId), bundle);
      threads.delete(conversationId);
      threads.set(conversationId, state);
      if (threads.size > REMEMBERED_THREADS) {
        const oldest = threads.keys().next().value;
        if (oldest) threads.delete(oldest);
      }
      return delivery;
    },
    peek: (conversationId, bundle) => next(threads.get(conversationId), bundle).delivery
  };
}
