import type { z } from "zod";
import type { runBudgetSchema } from "@shared/conversations/budget";

export type RunBudget = z.infer<typeof runBudgetSchema>;
