import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { Clock } from "./provisioning.types";

/** Nora's private billing service, over a service binding. It trusts its caller, so pass only verified user IDs. */
export interface PlusBilling {
  standing(userId: string): Promise<{ readonly active: boolean }>;
  /** Cancels any subscription for good, for a deleted account. Safe to repeat, and for someone who never had one. */
  close(userId: string): Promise<void>;
}

/** When the account set up its first bot on a server. Written once and never moved. */
export interface ServerBotsTrialStore {
  read(userId: string): Promise<Date | null>;
  start(userId: string, at: Date): Promise<void>;
}

export interface PlanServiceDeps {
  /** Null where Nora Plus is not sold, which makes everyone free. */
  readonly billing: PlusBilling | null;
  readonly trials: ServerBotsTrialStore;
  readonly clock: Clock;
  readonly freeRuntimes: number;
  /** Null leaves bots on servers unlimited for everyone. */
  readonly serverBotsTrialDays: number | null;
  readonly upgradeUrl: string | null;
}

export interface PlanService {
  read(userId: string): Promise<AccountPlan>;
  /** Starts the account's one trial if it has not started, and answers with the plan as it is afterwards. */
  startServerBotsTrial(userId: string): Promise<AccountPlan>;
  /** How many computers the account may have. Billing being out of reach never stops a subscriber. */
  maxRuntimes(userId: string): Promise<number>;
}
