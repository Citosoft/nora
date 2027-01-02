import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** Keeps servers this device talks to within the account's plan for bots, as a desktop does, so an account without one is treated alike. */
export interface BotLimits {
  /** Null until the account service has said. */
  getPlan(): AccountPlan | null;
  subscribe(listener: () => void): () => void;
  /** Tells a server its limit whenever it connects or its bots change here. Answers with the same session. */
  follow(session: RuntimeSession): RuntimeSession;
  /** Reads the plan again, for example after subscribing. */
  refresh(): void;
  /** Ends requests under way and forgets every server. */
  stop(): void;
}
export interface BotLimitsDeps {
  access: { plan(): Promise<AccountPlan>; startServerBotsTrial(): Promise<AccountPlan> };
  onBotsChanged(runtimeId: string, listener: () => void): () => void;
}
