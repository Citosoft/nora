import { z } from "zod";
import { connectorPollTriggerSchema, ROUTINE_MISSED_POLICIES, routineIdSchema, routineScheduleSchema } from "@shared/bots/routines/contracts";

/**
 * When a workflow starts by itself. Schedules and connector polling reuse the routine contracts so both owners
 * register with one scheduling core (`main/scheduling/`). `app-form` joins this union once apps have forms.
 */
export const workflowTriggerSchema = z.discriminatedUnion("kind", [
  /** Started by a person (or an agent through Nora's tools); the default. */
  z.object({ kind: z.literal("manual") }).strict(),
  z.object({
    kind: z.literal("schedule"),
    schedule: routineScheduleSchema,
    /** IANA zone the schedule is read in. */
    timezone: z.string().min(1).max(64),
    /** What happens to occurrences that came due while Nora was closed. */
    missedPolicy: z.enum(ROUTINE_MISSED_POLICIES)
  }).strict(),
  connectorPollTriggerSchema,
  z.object({
    kind: z.literal("workflow-finished"),
    /** A workflow in the same workspace. */
    workflowId: routineIdSchema,
    outcome: z.enum(["completed", "any"])
  }).strict()
]);

export const MANUAL_WORKFLOW_TRIGGER = { kind: "manual" } as const satisfies z.infer<typeof workflowTriggerSchema>;

/** The trigger fields of a workflow nobody has set to start by itself; also what stored workflows that predate triggers read as. */
export const MANUAL_TRIGGER_FIELDS = { trigger: MANUAL_WORKFLOW_TRIGGER, triggerEnabled: false } as const;
