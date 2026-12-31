import type { z } from "zod";
import type { orgBillingSchema, orgRestrictionSchema, plusBillingSchema } from "@shared/org-server/billing";

export type OrgBilling = z.infer<typeof orgBillingSchema>;
export type PlusBilling = z.infer<typeof plusBillingSchema>;
export type OrgRestriction = z.infer<typeof orgRestrictionSchema>;
