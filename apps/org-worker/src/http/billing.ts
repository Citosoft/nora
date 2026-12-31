import { billingRedirectSchema, orgBillingSchema } from "@shared/org-server/billing";
import { webAdminOrgPath } from "@shared/org-server/webAdmin";
import { OrgFailure } from "../core/orgFailure";
import { contractResponse } from "./responses";
import type { OrgBilling } from "@shared/types/org-server/billing.types";
import type { BilledOrg, BillingCheckoutResult, BillingPortalResult, BillingService, PlusService } from "../types/billing.types";
import type { Actor } from "../types/core.types";

export const LOAD_FAILED = "Billing could not be loaded. Try again shortly.";
export const CHECKOUT_FAILED = "The payment page could not be opened. Try again shortly.";
export const PORTAL_FAILED = "Billing could not be opened. Try again shortly.";

/** Null on servers without billing, which then have no billing routes either. */
export function requireBilling<T extends BillingService | PlusService>(billing: T | null): T {
  if (billing === null) throw new OrgFailure("not-found", "Not found.");
  return billing;
}

export async function reached<T>(work: Promise<T>, message: string): Promise<T> {
  try {
    return await work;
  } catch (error) {
    console.error("Billing failed", error instanceof Error ? error.message : "unknown error");
    throw new OrgFailure("internal", message);
  }
}

/** Sends the browser to the payment page, or says why there is none; `owner` is who is paying, such as "This organisation". */
export function checkoutResponse(result: BillingCheckoutResult, owner: string): Response {
  switch (result.kind) {
    case "redirect": return contractResponse(billingRedirectSchema, { url: result.url });
    case "subscribed": throw new OrgFailure("conflict", `${owner} already has a subscription.`);
    case "unavailable": throw new OrgFailure("conflict", "Subscriptions are not open yet.");
  }
}

export function portalResponse(result: BillingPortalResult, owner: string): Response {
  if (result.kind === "no-customer") throw new OrgFailure("conflict", `${owner} has no billing details yet.`);
  return contractResponse(billingRedirectSchema, { url: result.url });
}

const returnUrl = (publicOrigin: string, orgId: string): string => `${publicOrigin}${webAdminOrgPath(orgId, "billing")}`;

export async function loadBilling(billing: BillingService, { orgId, people, createdAt }: BilledOrg): Promise<OrgBilling> {
  return reached(billing.view(orgId, { people, createdAt }).then((view) => orgBillingSchema.parse({ ...view, people })),
    LOAD_FAILED);
}

export async function billingCheckoutResponse(billing: BillingService, org: BilledOrg, actor: Actor, publicOrigin: string): Promise<Response> {
  return checkoutResponse(await reached(billing.checkout(org.orgId, {
    name: org.name, email: actor.emailVerified ? actor.email : null, seats: org.people, returnUrl: returnUrl(publicOrigin, org.orgId)
  }), CHECKOUT_FAILED), "This organisation");
}

export async function billingPortalResponse(billing: BillingService, org: BilledOrg, publicOrigin: string): Promise<Response> {
  return portalResponse(await reached(billing.portal(org.orgId, returnUrl(publicOrigin, org.orgId)), PORTAL_FAILED), "This organisation");
}

/** Must succeed before an organisation is deleted, so nobody is charged for one that no longer exists. */
export async function closeBilling(billing: BillingService, org: BilledOrg): Promise<void> {
  await reached(billing.close(org.orgId), "The subscription could not be cancelled, so the organisation was not deleted. Try again shortly.");
}
