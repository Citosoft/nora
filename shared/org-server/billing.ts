import { serverBotsSchema } from "@shared/remote-access/plan";
import { z } from "zod";

/** What an organisation pays the operator of its server. Only Nora Cloud has billing; other servers answer `not-found`. */
export const orgBillingSchema = z.object({
  /** `past-due` still has access while the payment is retried. */
  state: z.enum(["none", "active", "past-due", "ended"]),
  /** False while the server is free, when nobody can subscribe. */
  checkoutOpen: z.boolean(),
  /** People in the organisation now. */
  people: z.number().int().positive(),
  billedSeats: z.number().int().nonnegative().nullable(),
  currency: z.string().length(3),
  /** Per person per month, in the currency's smallest unit. */
  unitAmount: z.number().int().nonnegative(),
  renewsAt: z.iso.datetime().nullable(),
  /** Set once cancelled: when access ends. */
  endsAt: z.iso.datetime().nullable(),
  pastDueSince: z.iso.datetime().nullable(),
  /** When the server stops being free, while it still is. */
  freeUntil: z.iso.datetime().nullable(),
  /** When the organisation becomes, or became, read-only for want of a paid subscription. */
  readOnlyFrom: z.iso.datetime().nullable()
});

/** What a signed-in person pays for their own Nora Plus, whichever organisations they belong to. */
export const plusBillingSchema = orgBillingSchema.pick({ state: true, checkoutOpen: true, currency: true, unitAmount: true, renewsAt: true, endsAt: true, pastDueSince: true })
  /** Their free trial of bots on servers. Null when the account service could not say. */
  .extend({ serverBots: serverBotsSchema.nullable() });

/** `due` is a deadline still ahead, told only to owners. `read-only` means nothing new can be added or changed. */
export const orgRestrictionSchema = z.object({ state: z.enum(["due", "read-only"]), from: z.iso.datetime() });

/** A page on the payment provider's site to send the owner to. */
export const billingRedirectSchema = z.object({ url: z.url({ protocol: /^https$/ }) });
