import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";

export type TaskImportSchedulePreset = "ask" | "manual" | "15m" | "60m" | "360m" | "1440m";

export interface TaskImportScheduleOption {
  id: TaskImportSchedulePreset;
  label: string;
  summary: string;
  intervalMinutes: number | null;
}

export interface TaskImportPromptInput {
  workspaceName: string;
  connectors: readonly Pick<Connector, "id" | "name">[];
  instructions: string;
  schedulePreset: TaskImportSchedulePreset;
}

export interface TaskImportLaunchPayload {
  projectId: string;
  connectorIds: string[];
  prompt: string;
  provider: ProviderBinding | null;
}

export interface ImportTasksDialogProps {
  open: boolean;
  projectId: string | null;
  workspaceName: string;
  onOpenChange(open: boolean): void;
  onOpenConnectorSettings(): void;
  onLaunch(payload: TaskImportLaunchPayload): Promise<void>;
}

export interface WorkspaceTaskSyncState {
  sources: readonly TaskImportSource[];
  loading: boolean;
  busySourceId: string | null;
  error: string | null;
  runNow(id: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface TaskHubSyncsCardProps {
  syncs: WorkspaceTaskSyncState;
  onImport(): void;
}
