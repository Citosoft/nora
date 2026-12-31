import type { OrgBilling, PlusBilling } from "@shared/types/org-server/billing.types";
import type { BillingSummary } from "@/types/billing.types";
import type { PlusSummary } from "@/types/plus.types";
import type { Fact } from "@/types/ui.types";
import { formatDate } from "./dates";

const CHECKOUT_RETURN = "checkout";

/** £5, or £7.50 when there are pence. */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" }).format(amount / 100);
}

const people = (count: number): string => count === 1 ? "1 person" : `${count} people`;

/** The page's words for an organisation that owes a subscription, whatever the reason. */
function owing(readOnlyFrom: string, now: Date): { readonly status: string; readonly consequence: string } {
  return new Date(readOnlyFrom) <= now
    ? { status: "Read-only", consequence: "Nothing new can be added or changed until then." }
    : { status: "Subscription needed", consequence: `The organisation becomes read-only on ${formatDate(readOnlyFrom)}.` };
}

/** What the billing page says about each state. */
export function billingSummary(billing: OrgBilling, now: Date): BillingSummary {
  const { currency, unitAmount, renewsAt, endsAt, pastDueSince, freeUntil, readOnlyFrom, checkoutOpen } = billing;
  const seats = billing.billedSeats ?? billing.people;
  const cost = (count: number): Fact[] => [
    { label: "Price", value: `${formatMoney(unitAmount, currency)} per person per month` },
    { label: "People", value: String(count) },
    { label: "Monthly cost", value: formatMoney(unitAmount * count, currency) }
  ];
  const owed = readOnlyFrom === null ? null : owing(readOnlyFrom, now);

  switch (billing.state) {
    case "none":
      if (!checkoutOpen) {
        return {
          status: freeUntil === null ? "Free for now" : `Free until ${formatDate(freeUntil)}`, urgent: false, action: null, hasHistory: false,
          detail: freeUntil === null ? "There is nothing to pay at the moment, and nothing will be charged automatically if that changes."
            : "There is nothing to pay until then, and nothing is charged automatically. You can subscribe here from that date.",
          facts: freeUntil === null ? [] : cost(billing.people)
        };
      }
      return {
        status: owed?.status ?? "Not subscribed", urgent: owed !== null, facts: cost(billing.people), action: { id: "subscribe", label: "Subscribe" }, hasHistory: false,
        detail: `Subscribe for ${people(billing.people)}. ${owed?.consequence ?? "You can cancel at any time."}`
      };
    case "active":
      return endsAt !== null
        ? { status: "Cancelled", detail: `Your subscription ends on ${formatDate(endsAt)}. You can restart it until then.`, urgent: false, facts: [...cost(seats), { label: "Ends", value: formatDate(endsAt) }], action: { id: "manage", label: "Restart subscription" }, hasHistory: true }
        : { status: "Active", detail: "The number of people is updated when someone joins or leaves.", urgent: false, facts: [...cost(seats), ...(renewsAt === null ? [] : [{ label: "Next payment", value: formatDate(renewsAt) }])], action: null, hasHistory: true };
    case "past-due":
      return {
        status: owed?.status === "Read-only" ? "Read-only" : "Payment failed", urgent: true, facts: cost(seats), action: { id: "manage", label: "Update payment details" }, hasHistory: true,
        detail: `${pastDueSince === null ? "A payment has" : `A payment due on ${formatDate(pastDueSince)} has`} not gone through. Update your card and pay the open invoice. ${owed?.consequence ?? ""}`.trim()
      };
    case "ended":
      return {
        status: owed?.status ?? "Ended", urgent: owed !== null, hasHistory: true, facts: checkoutOpen ? cost(billing.people) : [],
        detail: checkoutOpen ? `Your subscription has ended. Subscribe again for ${people(billing.people)}. ${owed?.consequence ?? ""}`.trim() : "Nothing more will be charged.",
        action: checkoutOpen ? { id: "subscribe", label: "Subscribe again" } : null
      };
  }
}

/** What the Nora Plus page says about each state. The price is always shown beside it. */
export function plusSummary({ state, checkoutOpen, renewsAt, endsAt, pastDueSince }: PlusBilling): PlusSummary {
  switch (state) {
    case "none":
    case "ended": {
      const hasHistory = state === "ended";
      if (!checkoutOpen) return { status: hasHistory ? "Ended" : "Coming soon", detail: "Nora Plus is not on sale yet.", urgent: false, facts: [], action: null, hasHistory };
      return { status: hasHistory ? "Ended" : null, urgent: false, facts: [], hasHistory, action: { id: "subscribe", label: hasHistory ? "Subscribe again" : "Get Nora Plus" },
        detail: hasHistory ? "Your subscription has ended. Subscribe again to get everything back as it was." : "You can cancel at any time." };
    }
    case "active":
      return endsAt !== null
        ? { status: "Cancelled", detail: `You have Nora Plus until ${formatDate(endsAt)}. You can restart it until then.`, urgent: false, facts: [], action: { id: "manage", label: "Restart subscription" }, hasHistory: true }
        : { status: "Active", detail: "You have Nora Plus on every device signed in to this account.", urgent: false, action: null, hasHistory: true,
            facts: renewsAt === null ? [] : [{ label: "Next payment", value: formatDate(renewsAt) }] };
    case "past-due":
      return { status: "Payment failed", urgent: true, facts: [], action: { id: "manage", label: "Update payment details" }, hasHistory: true,
        detail: `${pastDueSince === null ? "A payment has" : `A payment due on ${formatDate(pastDueSince)} has`} not gone through. Update your card and pay the open invoice to keep Nora Plus.` };
  }
}

/** Whether this page was opened by the payment page after paying. */
export function returnedFromCheckout(search: string): boolean {
  return new URLSearchParams(search).get(CHECKOUT_RETURN) === "done";
}
