import { Bot, CalendarClock, Send, ShieldCheck, UserCheck } from "lucide-react";
import type { FlowNodeSpec } from "@/components/app/types/workflowFlow.types";

/** The example shown on the empty Workflows page: a weekly report that is drafted, checked, approved and sent. */
export const EXAMPLE_NODES: readonly FlowNodeSpec[] = [
  { id: "trigger", kind: "trigger", kicker: "Trigger", title: "Every weekday", caption: "9:00 am", activeCaption: "Started on time", icon: CalendarClock },
  { id: "draft", kind: "agent", kicker: "Agent", title: "Draft the report", caption: "Gathers the updates", activeCaption: "Writing it up…", icon: Bot },
  { id: "review", kind: "review", kicker: "Reviewer", title: "Check the facts", caption: "A second agent checks", activeCaption: "Checking claims…", icon: ShieldCheck },
  { id: "approve", kind: "approval", kicker: "You", title: "Approve it", caption: "Inbox or your phone", activeCaption: "Waiting for you", icon: UserCheck },
  { id: "send", kind: "action", kicker: "Action", title: "Send to the team", caption: "Via a connected app", activeCaption: "Sending…", icon: Send }
];

/** Where in the example the reviewer can send work back, and to which step. */
export const REWORK = { from: 2, to: 1 } as const;
/** Index of the step that waits for a person, which shows the phone approval. */
export const APPROVAL_INDEX = 3;
/** How long each step stays active, then a final pause with every step done before the loop restarts. */
export const STEP_DURATIONS_MS: readonly number[] = [1400, 1700, 1700, 3000, 1500, 2600];
