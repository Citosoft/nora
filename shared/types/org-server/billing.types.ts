import type { z } from "zod";
import type { orgBillingSchema, orgRestrictionSchema } from "@shared/org-server/billing";

export type OrgBilling = z.infer<typeof orgBillingSchema>;
export type OrgRestriction = z.infer<typeof orgRestrictionSchema>;
