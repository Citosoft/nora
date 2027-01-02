import type { PlanAccess, ServerBots, ServerBotsOptions } from "@shared/types/remote-access/client/serverBots.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";

const allowedUntil = ({ serverBots }: AccountPlan): string | null => serverBots.kind === "trial" ? serverBots.endsAt : null;

export function createServerBots({ servers, onChanged }: ServerBotsOptions): ServerBots {
  let plan: AccountPlan | null = null;
  let queue: Promise<void> = Promise.resolve();

  /** Resolves with whether any server has bots. A server that fails is told again next time. */
  const tell = async (until: string | null): Promise<boolean> => {
    const answers = await Promise.allSettled(servers().map((server) => server.setBotAllowance({ until })));
    return answers.some((answer) => answer.status === "fulfilled" && answer.value.bots > 0);
  };
  const applyNow = async (access: PlanAccess, signal: AbortSignal): Promise<void> => {
    if (!plan || signal.aborted) return;
    const hasBots = await tell(allowedUntil(plan));
    if (!hasBots || signal.aborted || plan.serverBots.kind !== "trial-available") return;
    const started = await access.startServerBotsTrial(signal);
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
    refresh: (access, signal) => inTurn(async () => {
      const next = await access.plan(signal);
      if (signal.aborted) return;
      plan = next;
      onChanged();
      await applyNow(access, signal);
    }),
    apply: (access, signal) => inTurn(() => applyNow(access, signal)),
    forget() { plan = null; }
  };
}
