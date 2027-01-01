import { daysLabel, NORA_PLUS_NAME, trialDaysLeft } from "@shared/remote-access/plan";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { ServerBotsNotice, ServerBotsNoticePlace } from "@/components/app/types/plan.types";

/** How near the end the trial is mentioned again outside the places where a server is chosen. */
const REMIND_DAYS = 5;
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const ENDED = `Your free trial of bots on servers has ended. Your bots are kept, and work again with ${NORA_PLUS_NAME}.`;

/** Whether the account has neither Nora Plus nor a running trial, so its servers refuse new bots and pause the ones they have. */
export const serverBotsEnded = (plan: AccountPlan | null, now: number): boolean => plan?.serverBots.kind === "trial" && trialDaysLeft(plan.serverBots.endsAt, now) === 0;

/** What to say about using bots on servers, or null while there is nothing to say. `startSeen` is the trial whose start was dismissed. */
export function serverBotsNotice(plan: AccountPlan | null, place: ServerBotsNoticePlace, now: number, startSeen: string | null = null): ServerBotsNotice | null {
  if (!plan) return null;
  const { serverBots, upgradeUrl } = plan;
  const say = (text: string, more: Partial<ServerBotsNotice> = {}): ServerBotsNotice => ({ text, upgradeUrl, ended: false, startOf: null, ...more });
  switch (serverBots.kind) {
    case "unlimited": return null;
    case "trial-available":
      return place === "choosing" ? say(`Bots on servers are free to try for ${daysLabel(serverBots.days)}, then need ${NORA_PLUS_NAME}.`) : null;
    case "trial": {
      const { endsAt } = serverBots;
      const days = trialDaysLeft(endsAt, now);
      if (days === 0) return say(ENDED, { ended: true });
      if (place === "choosing" || days <= REMIND_DAYS) return say(`${daysLabel(days)} left of your free trial of bots on servers.`);
      return startSeen === endsAt ? null
        : say(`Your free trial of bots on servers has started. It ends on ${DAY_MONTH.format(new Date(endsAt))}.`, { startOf: endsAt });
    }
  }
}

/** Where the account stands with bots on servers, for Settings. Null while nothing is limited. */
export function serverBotsStatus(plan: AccountPlan, now: number): string | null {
  const { serverBots } = plan;
  if (plan.plan === "plus") return `Included with ${NORA_PLUS_NAME}.`;
  switch (serverBots.kind) {
    case "unlimited": return null;
    case "trial-available": return `Free to try for ${daysLabel(serverBots.days)}, starting with your first bot on a server.`;
    case "trial": {
      const days = trialDaysLeft(serverBots.endsAt, now);
      return days === 0 ? ENDED : `${daysLabel(days)} left of your free trial. It ends on ${DAY_MONTH.format(new Date(serverBots.endsAt))}.`;
    }
  }
}
