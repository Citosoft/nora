import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { BotDefinition, ChatBotProfile } from "@shared/types/bots/bots.types";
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

/** The connector-poll fields checked against the shared contract, with a user-facing reason when they cannot be saved. */
export type ConnectorPollDraftResult = { ok: true; trigger: RoutineConnectorPollTrigger } | { ok: false; error: string };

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

/** The schedule fields every schedule editor keeps at once, so switching the kind back and forth keeps what was typed. */
export interface RoutineScheduleDraft {
  timezone: string;
  missedPolicy: RoutineMissedPolicy;
  kind: RoutineScheduleKind;
  time: string;
  minute: number;
  weekday: number;
  day: number;
  amount: number;
  unit: RoutineIntervalUnit;
  /** Kept from the schedule being edited so an unchanged interval keeps its rhythm. */
  anchorAt: string | null;
  expression: string;
  date: string;
}

/** The connector-poll fields shared by routine and workflow triggers. */
export interface RoutineConnectorPollDraft {
  connectorId: string;
  tool: string;
  /** The tool's arguments as typed: a JSON object, or blank for none. */
  toolArgs: string;
  /** Optional JSONata expression picking the items to watch. */
  select: string;
  /** Optional property naming each item's stable id. */
  idField: string;
  pollMinutes: number;
}

/**
 * The editor's form state: every schedule and trigger field is kept at once so switching the schedule kind or trigger back and
 * forth keeps what the user typed; `routineInputFromDraft` reads only the fields the chosen kind and trigger use.
 */
export interface RoutineDraft extends RoutineScheduleDraft, RoutineConnectorPollDraft {
  name: string;
  instruction: string;
  active: boolean;
  workspaceId: string;
  runIn: RoutineRunPlace;
  quietWhenOk: boolean;
  useHeartbeatFile: boolean;
  /** What starts a run; an event trigger keeps the schedule fields (main still stores a schedule) but ignores them. */
  trigger: RoutineTriggerKind;
  sourceRoutineId: string;
  onStatus: RoutineChainStatus;
}

/** Who a routine belongs to: a bot, or Nora herself, who has no bot definition and reaches every usable connector. */
export type RoutineOwner = ChatBotProfile & Partial<Pick<BotDefinition, "connectorIds">>;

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
  bot: RoutineOwner;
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
/** Patchable fields of one editor section; routine and workflow drafts both extend the section drafts they share. */
export interface DraftSectionProps<Draft> { draft: Draft; disabled: boolean; onChange(patch: Partial<Draft>): void; }
export type RoutineScheduleFieldsProps = DraftSectionProps<RoutineScheduleDraft>;
/** The "When" step: the trigger choice and the fields that trigger uses. */
export interface RoutineTriggerFieldsProps extends RoutineStepFieldsProps {
  bot: RoutineOwner;
  /** The routine being edited, or null for a new one; it cannot run after itself. */
  routineId: string | null;
  routines: readonly Routine[];
}
/** Who a polled connector wakes and which connectors that owner may use; the poll fields themselves are the same for bots and workflows. */
export interface ConnectorPollScope {
  /** The connectors the owner may poll. */
  filter(connectors: readonly Connector[]): Connector[];
  /** Shown when the owner has no connector to watch. */
  emptyMessage: string;
  /** Label for a saved connector the owner can no longer use. */
  unavailableLabel: string;
  /** What polling does and what it wakes. */
  note: string;
}
export interface RoutineConnectorPollFieldsProps extends DraftSectionProps<RoutineConnectorPollDraft> { scope: ConnectorPollScope; }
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
