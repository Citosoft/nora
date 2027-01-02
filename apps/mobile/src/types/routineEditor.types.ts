import type { RoutineInput, RoutineRunPlace, RoutineScheduleDraft, RoutineScheduleKind } from "@shared/types/bots/routines.types";
import type { RemoteBot, RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** Schedules the phone's editor offers; intervals, expressions and event triggers are set up on the desktop or by asking the bot. */
export type PhoneScheduleKind = Exclude<RoutineScheduleKind, "interval" | "custom">;

/** What the editor holds, with numbers and times as typed so half-finished text is not corrected away. */
export interface RoutineForm extends Omit<RoutineScheduleDraft, "kind" | "minute" | "day"> {
  kind: PhoneScheduleKind;
  minute: string;
  day: string;
  name: string;
  instruction: string;
  workspaceId: string;
  runIn: RoutineRunPlace;
}
export type RoutineFormResult = { ok: true; input: RoutineInput } | { ok: false; error: string };

export interface RoutineEditorProps {
  bot: RemoteBot;
  session: RuntimeSession;
  onSaved(): void;
  /** Sets the routine up in the bot's chat instead. */
  onAsk(): void;
  onClose(): void;
}
export interface RoutineFormFieldsProps {
  form: RoutineForm;
  onChange(patch: Partial<RoutineForm>): void;
}
export interface RoutineDeliveryProps extends RoutineFormFieldsProps {
  /** Empty for a bot that belongs to one workspace, whose routines always run there. */
  workspaces: readonly RemoteProject[];
}
