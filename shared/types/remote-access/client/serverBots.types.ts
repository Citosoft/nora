import type { BotAllowanceRequest, BotAllowanceResponse } from "@shared/types/remote-access/botAllowance.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";

/** A connected server that can be told how long its bots may work. */
export interface LimitableServer {
  setBotAllowance(request: BotAllowanceRequest): Promise<BotAllowanceResponse>;
}
/** One signed-in account's plan at the account service. */
export interface PlanAccess {
  plan(signal: AbortSignal): Promise<AccountPlan>;
  /** Starts the account's one trial, or answers with the one already started. */
  startServerBotsTrial(signal: AbortSignal): Promise<AccountPlan>;
}
export interface ServerBotsOptions {
  /** The servers that can be reached now. */
  servers(): readonly LimitableServer[];
  onChanged(): void;
}
/** Keeps the account's servers to what its plan allows for bots. */
export interface ServerBots {
  /** Null until the account service has said. */
  plan(): AccountPlan | null;
  /** Reads the plan and passes it on. Failing leaves everything as it was. */
  refresh(access: PlanAccess, signal: AbortSignal): Promise<void>;
  /** Tells every server again, which also notices the first bot on one. */
  apply(access: PlanAccess, signal: AbortSignal): Promise<void>;
  forget(): void;
}
