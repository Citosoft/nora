import type { LoopRun } from "@shared/types/loop.types";
import type { DesktopInbox, DesktopInboxDeps, InboxHost, InboxService, InboxServiceDeps } from "./inbox.types";

export interface StoredInboxDeps {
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
export interface InboxRuntimeDeps extends StoredInboxDeps, Omit<DesktopInboxDeps, "inbox"> {}
export interface InboxRuntime extends DesktopInbox { service: InboxService }
