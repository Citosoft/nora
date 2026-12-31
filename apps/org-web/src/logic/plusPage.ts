import { REMOTE_LIMITS } from "@shared/remote-access/constants";
import { daysLabel, PLUS_MAX_RUNTIMES, trialDaysLeft } from "@shared/remote-access/plan";
import type { PlusBilling } from "@shared/types/org-server/billing.types";
import { formatDate } from "./dates";
import type { ExampleBot, PlusQuestion } from "@/types/plus.types";

export const PLUS_INCLUDES: readonly string[] = [
  "Bots on your servers, with no time limit",
  `${PLUS_MAX_RUNTIMES} computers and servers, instead of ${REMOTE_LIMITS.maxRuntimesPerUser}`,
  "Everything in the free Nora app"
];

/** Promised on the website's pricing page but not built yet. Move each one up as it ships. */
export const PLUS_COMING: readonly string[] = [
  "Cloud artifacts: keep the pages, documents and apps your agents make online",
  "Share an artifact with a link, with no Nora account needed to open it",
  "Set a password or expiry date on a link, or turn it off",
  "Version history, so you can go back to an earlier artifact",
  "Bots, workflows and apps kept in sync across your computers"
];

export const PLUS_QUESTIONS: readonly PlusQuestion[] = [
  { question: "What counts as a computer or server?", answer: "Each one running Nora that is linked to your account, including the one you are on. Phones and browsers you connect from don’t count." },
  { question: "What happens if I cancel?", answer: "You keep Nora Plus until the end of the month you paid for. After that your bots are kept, but the ones on servers stop working until you subscribe again. Bots on your own computers carry on." },
  { question: "Does the price include AI usage?", answer: "No. Your bots use your own subscriptions or API keys, and you pay those providers directly." },
  { question: "Should I choose Nora Plus or Nora Cloud?", answer: "Nora Plus is for one person with several computers and servers. Nora Cloud is for a team that works together, with roles, approvals and a shared library. They are separate subscriptions." }
];

export const EXAMPLE_BOTS: readonly ExampleBot[] = [
  { name: "Scout", work: "Checking supplier prices", avatar: { seed: 1, shape: "circle", palette: "violet" } },
  { name: "Penny", work: "Matching this week’s invoices", avatar: { seed: 2, shape: "squircle", palette: "coral" } },
  { name: "Atlas", work: "Writing the morning summary", avatar: { seed: 3, shape: "cloud", palette: "blue" } }
];

/** Where someone without Nora Plus stands with bots on servers, or null when there is nothing to say. */
export function trialNote({ state, serverBots }: Pick<PlusBilling, "state" | "serverBots">, now: number): string | null {
  if (serverBots === null || state === "active" || state === "past-due") return null;
  switch (serverBots.kind) {
    case "unlimited": return null;
    case "trial-available": return `Bots on servers are free to try for ${daysLabel(serverBots.days)}, starting with your first one.`;
    case "trial": {
      const days = trialDaysLeft(serverBots.endsAt, now);
      return days === 0 ? "Your free trial of bots on servers has ended. Your bots are kept, and work again once you subscribe."
        : `${daysLabel(days)} left of your free trial of bots on servers. It ends on ${formatDate(serverBots.endsAt)}.`;
    }
  }
}
