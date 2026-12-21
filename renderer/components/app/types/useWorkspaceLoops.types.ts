import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import type { LoopTriggerStatus } from "@shared/types/loopTrigger.types";

export interface UseWorkspaceLoopsResult {
  definitions: LoopDefinition[];
  runs: LoopRun[];
  /** Scheduler status of armed workflow triggers, by workflow id. */
  triggerStatuses: Record<string, LoopTriggerStatus>;
  isLoading: boolean;
  errorMessage: string | null;
  refresh: () => Promise<void>;
  upsertDefinition: (definition: LoopDefinition) => void;
  removeDefinition: (definitionId: string) => Promise<void>;
  upsertRun: (run: LoopRun) => void;
  removeRun: (runId: string) => Promise<boolean>;
}
