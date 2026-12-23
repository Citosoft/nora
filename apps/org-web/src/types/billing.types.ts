import type { Fact } from "./ui.types";

/** `subscribe` opens the payment page; `manage` opens the provider's page for cards, invoices and cancelling. */
export type BillingActionId = "subscribe" | "manage";

export interface RestrictionNotice {
  readonly title: string;
  readonly detail: string;
  /** Whether this member can put it right. */
  readonly owner: boolean;
}

export interface BillingSummary {
  readonly status: string;
  readonly detail: string;
  /** Something the owner must act on. */
  readonly urgent: boolean;
  readonly facts: readonly Fact[];
  /** The one thing to do next, if anything. */
  readonly action: { readonly id: BillingActionId; readonly label: string } | null;
  /** Whether there are payment details and invoices to look at. */
  readonly hasHistory: boolean;
}
