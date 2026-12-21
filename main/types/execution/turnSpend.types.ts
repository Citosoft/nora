import type { ExecutionCost } from "@shared/types/conversation/contracts.types";

/**
 * Splits a runtime's running session spend into per-turn shares. Runtimes such as Claude and ACP agents report a
 * cumulative total, so a turn's cost is the difference between the totals at its end and at the previous turn's end.
 */
export interface CumulativeSpendMeter {
  /** Records the runtime's latest running total. */
  observe(total: number, currency: string): void;
  /** The spend since the previous settle, or undefined when it cannot be known (resumed session, reset or no report). */
  settle(): ExecutionCost | undefined;
}
