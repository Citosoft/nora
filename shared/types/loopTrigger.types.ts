import type { z } from "zod";
import type { workflowTriggerSchema } from "@shared/loops/triggers";

export type LoopTrigger = z.infer<typeof workflowTriggerSchema>;
export type LoopTriggerKind = LoopTrigger["kind"];

/** What the last automatic start of a workflow did, so a silent skip or failure can be shown instead of guessed at. */
export interface LoopTriggerOutcome {
  at: string;
  outcome: "started" | "skipped" | "failed";
  message: string;
}

/** What the scheduler is doing for one armed workflow trigger; shown beside the workflow. */
export interface LoopTriggerStatus {
  projectId: string;
  definitionId: string;
  /** Next scheduled start or connector poll; null when the trigger reacts to other workflows or has finished. */
  nextRunAt: string | null;
  lastFired: LoopTriggerOutcome | null;
}
