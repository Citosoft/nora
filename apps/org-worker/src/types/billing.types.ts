import type { Clock } from "./core.types";

/** The organisation being billed, as its own data has it. */
export interface BilledOrg {
  readonly orgId: string;
  readonly name: string;
  readonly people: number;
  readonly createdAt: string;
}

/** What this server last told billing, and what it heard back. Times are in milliseconds. */
export interface OrgStanding {
  readonly people: number | null;
  readonly checkedAt: number;
  readonly readOnlyFrom: number | null;
}

export type BillingReport = Pick<BilledOrg, "people" | "createdAt">;

export interface BillingCheckout {
  readonly name: string;
  readonly email: string | null;
  readonly seats: number;
  readonly returnUrl: string;
}

export type BillingCheckoutResult = { readonly kind: "redirect"; readonly url: string } | { readonly kind: "subscribed" } | { readonly kind: "unavailable" };
export type BillingPortalResult = { readonly kind: "redirect"; readonly url: string } | { readonly kind: "no-customer" };

/**
 * The operator's billing service. It holds the payment provider's keys and trusts its caller, so this server must
 * check that the person is an owner before every call but `report`. `view` is untyped here and parsed before use.
 */
export interface BillingService {
  view(orgId: string, org: BillingReport): Promise<object>;
  checkout(orgId: string, input: BillingCheckout): Promise<BillingCheckoutResult>;
  portal(orgId: string, returnUrl: string): Promise<BillingPortalResult>;
  /** Says how many people there are, and hears when the organisation becomes read-only, if it owes anything. */
  report(orgId: string, org: BillingReport): Promise<{ readonly readOnlyFrom: string | null }>;
  /** Cancels any subscription. Fails if anything might still charge. */
  close(orgId: string): Promise<void>;
}

/** One person's Nora Plus, from the same service and as trusting: pass only the verified caller's own ID. */
export interface PlusService {
  view(userId: string): Promise<object>;
  checkout(userId: string, input: Omit<BillingCheckout, "seats">): Promise<BillingCheckoutResult>;
  portal(userId: string, returnUrl: string): Promise<BillingPortalResult>;
}

/** Nora's account service, as trusting: pass only the verified caller's own ID. */
export interface AccountPlans {
  serverBots(userId: string): Promise<object>;
}

/** The part of an org its billing reports are built from. */
export interface StandingSource {
  /** Null once the organisation is deleted. */
  billedOrg(): BilledOrg | null;
  standing(): OrgStanding;
  saveStanding(standing: OrgStanding): void;
}

export interface StandingReporterDeps {
  readonly source: StandingSource;
  readonly billing: Pick<BillingService, "report">;
  readonly clock: Clock;
  readonly onError: (error: unknown) => void;
}

export interface StandingReporter {
  /** Reports when the number of people has changed, and otherwise hourly. */
  used(): Promise<void>;
  /** Asks again before a change is refused, so an owner who has just paid is not. */
  confirm(): Promise<void>;
}
