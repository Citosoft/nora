import { PLUS_MAX_RUNTIMES } from "@shared/remote-access/plan";
import type { AccountPlan, ServerBots } from "@shared/types/remote-access/plan.types";
import { UpstreamError } from "../errors/upstreamError";
import type { PlanService, PlanServiceDeps } from "../types/plan.types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function createPlanService(deps: PlanServiceDeps): PlanService {
  const { billing, trials, serverBotsTrialDays: days } = deps;
  const plusRuntimes = Math.max(PLUS_MAX_RUNTIMES, deps.freeRuntimes);

  async function hasPlus(userId: string): Promise<boolean> {
    if (billing === null) return false;
    try {
      return (await billing.standing(userId)).active;
    } catch (error) {
      console.error("Billing failed", error instanceof Error ? error.message : "unknown error");
      throw new UpstreamError("billing", null, "standing failed");
    }
  }

  const planOf = (plus: boolean, serverBots: ServerBots): AccountPlan =>
    ({ plan: plus ? "plus" : "free", maxRuntimes: plus ? plusRuntimes : deps.freeRuntimes, serverBots, upgradeUrl: deps.upgradeUrl });
  const trialFrom = (startedAt: Date, length: number): ServerBots => ({ kind: "trial", endsAt: new Date(startedAt.getTime() + length * DAY_MS).toISOString() });

  return {
    async read(userId) {
      const plus = await hasPlus(userId);
      if (plus || days === null) return planOf(plus, { kind: "unlimited" });
      const startedAt = await trials.read(userId);
      return planOf(plus, startedAt === null ? { kind: "trial-available", days } : trialFrom(startedAt, days));
    },
    async startServerBotsTrial(userId) {
      const plan = await this.read(userId);
      if (plan.serverBots.kind !== "trial-available" || days === null) return plan;
      const startedAt = deps.clock.now();
      await trials.start(userId, startedAt);
      return { ...plan, serverBots: trialFrom(startedAt, days) };
    },
    async maxRuntimes(userId) {
      try {
        return (await hasPlus(userId)) ? plusRuntimes : deps.freeRuntimes;
      } catch {
        return plusRuntimes;
      }
    }
  };
}
