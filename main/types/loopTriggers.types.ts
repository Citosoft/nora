import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import type { LoopTriggerOutcome, LoopTriggerStatus } from "@shared/types/loopTrigger.types";
import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { ScheduleTimeout } from "@main/types/scheduling/timer.types";
import type { PollState } from "@main/types/scheduling/poll.types";
import type { LoopLaunchPort } from "./loopLaunch.types";

/** Runtime state of one workflow's armed trigger. The definition owns the setting; this owns what the scheduler has done with it. */
export interface LoopTriggerEntry {
  projectId: string;
  definitionId: string;
  /** Serialised trigger the entry was made for; a changed trigger starts fresh (new schedule, new poll baseline). */
  triggerKey: string;
  /** Next scheduled start or connector poll; null for triggers that react to other workflows and for finished one-time schedules. */
  nextRunAt: string | null;
  poll: PollState | null;
  lastFired: LoopTriggerOutcome | null;
}

export interface LoopTriggerState {
  version: 1;
  entries: LoopTriggerEntry[];
}

export interface LoopTriggerServiceDeps {
  store: JsonFileStore<LoopTriggerState>;
  /** Workspaces whose workflows may trigger. */
  projects(): ReadonlyArray<{ id: string; name: string }>;
  listDefinitions(projectId: string): Promise<LoopDefinition[]>;
  listRuns(projectId: string): Promise<LoopRun[]>;
  launch: LoopLaunchPort;
  /** Absent when connectors are unavailable; connector-poll triggers then record that instead of polling. */
  connectors: ConnectorToolAccess | null;
  clock(): number;
  schedule: ScheduleTimeout;
  onError(error: unknown): void;
  /** Called when an armed trigger's next run or last outcome changes. */
  onStatusChanged(status: LoopTriggerStatus): void;
}

export interface LoopTriggerService {
  /** Loads saved state, settles occurrences missed while Nora was closed and arms the timer. */
  start(): Promise<void>;
  /** Re-reads every workflow's trigger; call after a definition is saved or deleted. */
  refresh(): Promise<void>;
  /** Feed every run change; starts workflows that follow a run that just finished. */
  observeRun(run: LoopRun): void;
  /** What the last automatic start of this workflow did, or null. */
  lastOutcome(projectId: string, definitionId: string): LoopTriggerOutcome | null;
  /** Status of every armed trigger in a workspace. */
  statuses(projectId: string): LoopTriggerStatus[];
  dispose(): void;
}
