import { plusBillingSchema } from "@shared/org-server/billing";
import { serverBotsSchema } from "@shared/remote-access/plan";
import { WEB_ADMIN_PLUS_PATH } from "@shared/org-server/webAdmin";
import { CHECKOUT_FAILED, checkoutResponse, LOAD_FAILED, PORTAL_FAILED, portalResponse, reached } from "./billing";
import { contractResponse } from "./responses";
import type { PlusBilling } from "@shared/types/org-server/billing.types";
import type { ServerBots } from "@shared/types/remote-access/plan.types";
import type { AccountPlans, PlusService } from "../types/billing.types";
import type { Actor } from "../types/core.types";

const returnUrl = (publicOrigin: string): string => `${publicOrigin}${WEB_ADMIN_PLUS_PATH}`;

/** Not knowing about the trial never hides what someone pays. */
async function serverBotsFor(plans: AccountPlans | null, userId: string): Promise<ServerBots | null> {
  if (plans === null) return null;
  try {
    return serverBotsSchema.parse(await plans.serverBots(userId));
  } catch (error) {
    console.error("Trial could not be read", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

export async function plusBillingResponse(plus: PlusService, plans: AccountPlans | null, actor: Actor): Promise<Response> {
  const load = async (): Promise<PlusBilling> => {
    const [view, serverBots] = await Promise.all([plus.view(actor.userId), serverBotsFor(plans, actor.userId)]);
    return plusBillingSchema.parse({ ...view, serverBots });
  };
  return contractResponse(plusBillingSchema, await reached(load(), LOAD_FAILED));
}

export async function plusCheckoutResponse(plus: PlusService, actor: Actor, publicOrigin: string): Promise<Response> {
  const email = actor.emailVerified ? actor.email : null;
  return checkoutResponse(await reached(plus.checkout(actor.userId, { name: actor.name ?? email ?? "Nora user", email, returnUrl: returnUrl(publicOrigin) }), CHECKOUT_FAILED), "Your account");
}

export async function plusPortalResponse(plus: PlusService, actor: Actor, publicOrigin: string): Promise<Response> {
  return portalResponse(await reached(plus.portal(actor.userId, returnUrl(publicOrigin)), PORTAL_FAILED), "Your account");
}
