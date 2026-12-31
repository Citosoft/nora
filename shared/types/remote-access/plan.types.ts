import type { z } from "zod";
import type { accountPlanSchema, serverBotsSchema } from "@shared/remote-access/plan";

export type AccountPlan = z.infer<typeof accountPlanSchema>;
export type ServerBots = z.infer<typeof serverBotsSchema>;
