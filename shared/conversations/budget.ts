import { z } from "zod";
import type { RunBudget } from "@shared/types/conversation/budget.types";

/** Upper bound for per-run USD spending caps across routines, workflows, and threads. */
export const MAX_BUDGET_USD = 1_000;

/** Upper bound for API-side token task budgets. */
export const MAX_TASK_BUDGET_TOKENS = 100_000_000;

export const runBudgetSchema = z.object({
  /** Maximum spend in USD for a single provider query/run. */
  maxBudgetUsd: z.number().finite().positive().max(MAX_BUDGET_USD).optional(),
  /** API-side token task budget so the model can pace tool use before hitting the limit. */
  taskBudget: z.object({
    total: z.number().int().positive().max(MAX_TASK_BUDGET_TOKENS)
  }).strict().optional()
}).strict();

/** Builds a normalized `RunBudget` when at least one cap is configured; otherwise returns `undefined`. */
export function buildRunBudget(input: { maxBudgetUsd?: number | null; taskBudgetTokens?: number | null } | undefined): RunBudget | undefined {
  if (!input) return undefined;
  const maxBudgetUsd = typeof input.maxBudgetUsd === "number" && Number.isFinite(input.maxBudgetUsd) && input.maxBudgetUsd > 0
    ? input.maxBudgetUsd : undefined;
  const taskBudget = typeof input.taskBudgetTokens === "number" && Number.isInteger(input.taskBudgetTokens) && input.taskBudgetTokens > 0
    ? { total: input.taskBudgetTokens } : undefined;
  if (maxBudgetUsd === undefined && taskBudget === undefined) return undefined;
  return {
    ...(maxBudgetUsd !== undefined ? { maxBudgetUsd } : {}),
    ...(taskBudget !== undefined ? { taskBudget } : {})
  };
}
