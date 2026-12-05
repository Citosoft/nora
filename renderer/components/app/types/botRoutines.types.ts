import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { Routine, RoutineActivityStats, RoutineInput, RoutineIntervalUnit, RoutineMissedPolicy, RoutineRun, RoutineRunPlace, RoutineScheduleKind, RoutineTemplate,
  RoutineTrigger } from "@shared/types/bots/routines.types";

export type RoutineTriggerKind = RoutineTrigger["kind"];
export type RoutineConnectorPollTrigger = Extract<RoutineTrigger, { kind: "connector-poll" }>;
export type RoutineChainTrigger = Extract<RoutineTrigger, { kind: "after-routine" }>;
export type RoutineChainStatus = RoutineChainTrigger["onStatus"];
/** The tool arguments typed in the editor, read as a JSON object; blank text means no arguments. */
export type RoutineToolArgsResult = { ok: true; args: RoutineConnectorPollTrigger["args"] } | { ok: false; error: string };
/** The draft's trigger checked against the routine contract, with a user-facing reason when it cannot be saved. */
export type RoutineTriggerDraftResult = { ok: true; trigger: RoutineTrigger } | { ok: false; error: string };

export interface BotRoutinesState {
  routines: readonly Routine[];
  runs: readonly RoutineRun[];
  /** The bot's recent run activity, or null when main did not report it. */
  stats: RoutineActivityStats | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  create(input: RoutineInput): Promise<boolean>;
  update(id: string, input: RoutineInput): Promise<boolean>;
  setActive(id: string, active: boolean): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  runNow(id: string): Promise<boolean>;
}

/**
 * The editor's form state: every schedule and trigger field is kept at once so switching the schedule kind or trigger back and
 * forth keeps what the user typed; `routineInputFromDraft` reads only the fields the chosen kind and trigger use.
 */
export interface RoutineDraft {
  name: string;
  instruction: string;
  active: boolean;
  timezone: string;
  workspaceId: string;
  runIn: RoutineRunPlace;
  missedPolicy: RoutineMissedPolicy;
  quietWhenOk: boolean;
  useHeartbeatFile: boolean;
  kind: RoutineScheduleKind;
  time: string;
  minute: number;
  weekday: number;
  day: number;
  amount: number;
  unit: RoutineIntervalUnit;
  /** Kept from the routine being edited so an unchanged interval keeps its rhythm. */
  anchorAt: string | null;
  expression: string;
  date: string;
  /** What starts a run; an event trigger keeps the schedule fields (main still stores a schedule) but ignores them. */
  trigger: RoutineTriggerKind;
  connectorId: string;
  tool: string;
  /** The tool's arguments as typed: a JSON object, or blank for none. */
  toolArgs: string;
  /** Optional JSONata expression picking the items to watch. */
  select: string;
  /** Optional property naming each item's stable id. */
  idField: string;
  pollMinutes: number;
  sourceRoutineId: string;
  onStatus: RoutineChainStatus;
}

export interface BotRoutinesSectionProps {
  bot: BotDefinition;
  workspaces: readonly NativeWorkspace[];
  currentWorkspace: NativeWorkspace | null;
  /** Opens a run's thread, or null when it is not listed in this window. */
  openerFor(conversationId: string): (() => void) | null;
}
export interface DeleteRoutineDialogProps { routine: Routine; busy: boolean; onConfirm(): void; onClose(): void; }
export interface RoutineRowProps {
  routine: Routine;
  /** When the routine runs, with a chained source routine named. */
  when: string;
  lastRun: RoutineRun | null;
  workspaceName: string;
  disabled: boolean;
  onEdit(): void;
  onToggle(): void;
  onRunNow(): void;
  onRemove(): void;
}
export interface RoutineEditorDialogProps {
  bot: BotDefinition;
  routine: Routine | null;
  /** Workspaces the routine may run in; a workspace bot offers only its own. */
  workspaces: readonly NativeWorkspace[];
  defaultWorkspaceId: string;
  /** The bot's routines, offered as sources to run after; the routine being edited is left out. */
  routines: readonly Routine[];
  busy: boolean;
  error: string | null;
  onSave(input: RoutineInput): Promise<boolean>;
  onClose(): void;
}
/** The editor's steps in order; a new routine starts by picking a template, an existing one starts at its task. */
export type RoutineEditorStep = "template" | "task" | "schedule" | "delivery";
export interface RoutineEditorStepInfo { id: RoutineEditorStep; title: string; summary: string; complete: boolean; }
/** Shared by every step's fields: the draft, whether the form is locked, and a patch to apply. */
export interface RoutineStepFieldsProps { draft: RoutineDraft; disabled: boolean; onChange(patch: Partial<RoutineDraft>): void; }
export type RoutineScheduleFieldsProps = RoutineStepFieldsProps;
/** The "When" step: the trigger choice and the fields that trigger uses. */
export interface RoutineTriggerFieldsProps extends RoutineStepFieldsProps {
  bot: BotDefinition;
  /** The routine being edited, or null for a new one; it cannot run after itself. */
  routineId: string | null;
  routines: readonly Routine[];
}
export interface RoutineConnectorPollFieldsProps extends RoutineStepFieldsProps { bot: BotDefinition; }
export interface RoutineChainFieldsProps extends RoutineStepFieldsProps { sources: readonly Routine[]; }
export interface RoutineTaskFieldsProps extends RoutineStepFieldsProps { botName: string; }
export interface RoutineDeliveryFieldsProps extends RoutineStepFieldsProps { workspaces: readonly NativeWorkspace[]; }
export interface RoutineTemplatePickerProps { selectedId: string | null; disabled: boolean; onPick(templateId: string | null): void; }
export interface RoutineEditorStepRailProps { steps: readonly RoutineEditorStepInfo[]; current: RoutineEditorStep; reachable(step: RoutineEditorStep): boolean; onSelect(step: RoutineEditorStep): void; }
export interface RoutineRunListProps { runs: readonly RoutineRun[]; timezoneFor(routineId: string): string; openerFor(conversationId: string): (() => void) | null; }

export interface RoutineActivitySummaryProps { stats: RoutineActivityStats; }

export interface RoutinePresetDetailsProps {
  template: RoutineTemplate;
}
