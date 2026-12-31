import type { AccountSession } from "@main/types/account/session.types";
import type { ServerBots, ServerBotsOptions } from "@main/types/remote-runtimes/serverBots.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";

const allowedUntil = ({ serverBots }: AccountPlan): string | null => serverBots.kind === "trial" ? serverBots.endsAt : null;

export function createServerBots({ control, servers, onChanged }: ServerBotsOptions): ServerBots {
  let plan: AccountPlan | null = null;
  let queue: Promise<void> = Promise.resolve();

  /** Resolves with whether any server has bots. A server that fails is told again next time. */
  const tell = async (until: string | null): Promise<boolean> => {
    const answers = await Promise.allSettled(servers().map((server) => server.setBotAllowance({ until })));
    return answers.some((answer) => answer.status === "fulfilled" && answer.value.bots > 0);
  };
  const applyNow = async (account: AccountSession, signal: AbortSignal): Promise<void> => {
    if (!plan || signal.aborted) return;
    const hasBots = await tell(allowedUntil(plan));
    if (!hasBots || signal.aborted || plan.serverBots.kind !== "trial-available") return;
    const started = await control.startServerBotsTrial(account, signal);
    if (signal.aborted) return;
    plan = started;
    onChanged();
    await tell(allowedUntil(started));
  };
  /** One at a time, so an older answer never overtakes a newer one. */
  const inTurn = (work: () => Promise<void>): Promise<void> => {
    queue = queue.then(work).catch((error: unknown) => { console.warn("Bots on servers could not be checked:", error instanceof Error ? error.message : error); });
    return queue;
  };

  return {
    plan: () => plan,
    refresh: (account, signal) => inTurn(async () => {
      const next = await control.plan(account, signal);
      if (signal.aborted) return;
      plan = next;
      onChanged();
      await applyNow(account, signal);
    }),
    apply: (account, signal) => inTurn(() => applyNow(account, signal)),
    forget() { plan = null; }
  };
}
