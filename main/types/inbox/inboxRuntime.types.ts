import type { LoopRun } from "@shared/types/loop.types";
import type { DesktopInboxDeps, InboxHost, InboxService, InboxServiceDeps } from "./inbox.types";

export interface InboxRuntimeDeps extends Omit<DesktopInboxDeps, "inbox"> {
  host: InboxHost;
  stateDirectory: string;
  /** Shell projects whose workflow runs the inbox follows. */
  projectIds(): string[];
  respondWorkflow?: InboxServiceDeps["respondWorkflow"];
  listWorkflowRuns(projectId: string): Promise<LoopRun[]>;
  workspaceForProject: InboxServiceDeps["workspaceForProject"];
  connectors: InboxServiceDeps["connectors"];
  alerts: InboxServiceDeps["alerts"];
  orgApprovals?: InboxServiceDeps["orgApprovals"];
  orgThreads?: InboxServiceDeps["orgThreads"];
}
export interface InboxRuntime { service: InboxService; stop(): void; }
