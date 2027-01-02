import type { LoopDefinition } from "@shared/types/loop.types";
import type { LoopTrigger, LoopTriggerKind } from "@shared/types/loopTrigger.types";
import type { RoutineScheduleDraft } from "@shared/types/bots/routines.types";
import type { RoutineConnectorPollDraft } from "@/components/app/types/botRoutines.types";

export type LoopTriggerOutcome = Extract<LoopTrigger, { kind: "workflow-finished" }>["outcome"];

/**
 * The designer's trigger form state. Every trigger's fields are kept at once so switching kinds back and forth keeps what was
 * typed; `loopTriggerFromDraft` reads only the fields the chosen kind uses.
 */
export interface LoopTriggerDraft extends RoutineScheduleDraft, RoutineConnectorPollDraft {
  trigger: LoopTriggerKind;
  /** Whether the trigger is armed; meaningless for manual. */
  enabled: boolean;
  afterWorkflowId: string;
  outcome: LoopTriggerOutcome;
}

export type LoopTriggerDraftResult = { ok: true; trigger: LoopTrigger } | { ok: false; error: string };

export interface WorkflowTriggerFieldsProps {
  draft: LoopTriggerDraft;
  /** The workspace the workflow belongs to; its connectors are the ones a poll may watch. */
  workspaceId: string;
  /** Workflows this one may run after (never itself or one that already follows it). */
  sources: readonly LoopDefinition[];
  onChange(patch: Partial<LoopTriggerDraft>): void;
}

export interface WorkflowChainFieldsProps {
  draft: Pick<LoopTriggerDraft, "afterWorkflowId" | "outcome">;
  sources: readonly LoopDefinition[];
  onChange(patch: Partial<Pick<LoopTriggerDraft, "afterWorkflowId" | "outcome">>): void;
}
