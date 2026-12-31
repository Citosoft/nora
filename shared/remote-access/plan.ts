import { z } from "zod";

/**
 * What the account's plan allows, from the account service. Unlike most contracts here it is not strict, so the service can
 * say more later without breaking released apps.
 */
export const serverBotsSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("unlimited") }),
  /** Free until the first bot is set up on a server, then for this many days. */
  z.object({ kind: z.literal("trial-available"), days: z.number().int().positive() }),
  /** Over once `endsAt` has passed. */
  z.object({ kind: z.literal("trial"), endsAt: z.string().datetime() })
]);
export const accountPlanSchema = z.object({
  plan: z.enum(["free", "plus"]),
  maxRuntimes: z.number().int().positive(),
  serverBots: serverBotsSchema,
  /** Where to subscribe. Null while Nora Plus is not on sale. */
  upgradeUrl: z.string().url().startsWith("https://").nullable()
});

export const PLAN_ROUTES = Object.freeze({
  plan: "/v1/plan",
  /** `POST` starts the account's one trial, or answers with the one already started. */
  serverBotsTrial: "/v1/plan/server-bots-trial"
});

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysLabel = (days: number): string => `${days} ${days === 1 ? "day" : "days"}`;
/** Whole days left, counting a part day as one, so the last day reads "1 day" and zero means over. */
export const trialDaysLeft = (endsAt: string, now: number): number => Math.max(0, Math.ceil((Date.parse(endsAt) - now) / DAY_MS));

/** Free accounts have `REMOTE_LIMITS.maxRuntimesPerUser`. */
export const PLUS_MAX_RUNTIMES = 10;
export const NORA_PLUS_NAME = "Nora Plus";
