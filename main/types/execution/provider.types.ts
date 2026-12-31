import type { ProviderSignIn } from "./signIn.types";
import type { z } from "zod";
import type { providerUpdateSchema } from "@main/execution/providerUpdateSchema";
import type { ContextReading, Conversation, ConversationRun, ProviderBinding, RequestResponse, RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { ExecutionState } from "./store.types";
import type { ProviderCapabilities } from "@shared/types/provider/capabilities.types";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import type { RequestQuestion, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { SteeringResult } from "./steering.types";
import type { UserMessageInput } from "@shared/types/conversation/messageAttachments.types";
import type { ExternalSessionReader } from "./externalSessions.types";
import type { ProviderFollowUpSource } from "./followUp.types";
import type { ProviderBackgroundTasksSource } from "./backgroundTasks.types";

export type ProviderUpdate = z.infer<typeof providerUpdateSchema>;
export type EmitProviderUpdate = (update: ProviderUpdate) => void;
export interface ProviderExecution {
  snapshot: ExecutionState;
  run: ConversationRun;
}
import type { McpAction, McpResult } from "@shared/types/provider/mcp.types";
import type { SkillsResult } from "@shared/types/provider/skills.types";
import type { ProviderAccountAction, ProviderAccountResult } from "@shared/types/provider/account.types";
import type { ProviderMcpAppAction, ProviderMcpAppResult } from "./mcpApp.types";

export type ChatQuestionHandler = (question: RequestQuestion, signal: AbortSignal) => Promise<string[] | null>;

export interface ExecutionProvider {
  /** A question tool for chat runtimes without a standard model-facing tool. */
  chatQuestionFor?(conversationId: string): ChatQuestionHandler | undefined;
  readonly externalSessions?: ExternalSessionReader;
  /** Turns the runtime starts by itself; the host queues each as a `background-task` run that `start` then attaches to. */
  readonly followUps?: ProviderFollowUpSource;
  /** Live background work still running between turns; the host mirrors each list onto the conversation header. */
  readonly backgroundTasks?: ProviderBackgroundTasksSource;
  /** Stops one running background task on this conversation, or every live background task when `taskId` is omitted. */
  stopBackgroundTask?(conversation: Conversation, taskId?: string): Promise<void>;
  mcp?(workspace: WorkspaceRef | null, action: McpAction): Promise<McpResult>;
  /** Serves MCP Apps widgets: reads a tool's `ui://` resource or runs a widget's own tool call on the conversation's native session. */
  mcpApp?(conversation: Conversation, action: ProviderMcpAppAction): Promise<ProviderMcpAppResult>;
  /** Lists the skills the runtime offers in a checkout; `refresh` re-scans skill folders. */
  skills?(workspace: WorkspaceRef, refresh: boolean): Promise<SkillsResult>;
  /** Reads or starts sign-in for the runtime's own account, through the runtime's API where it offers one. */
  account?(action: ProviderAccountAction): Promise<ProviderAccountResult>;
  /** Signs in with a browser on any device; absent when the runtime needs one on this computer. */
  readonly signIn?: ProviderSignIn;
  readonly kind: ProviderBinding["kind"];
  readonly instanceId: string;
  readonly capabilities: ProviderCapabilities;
  steer?(execution: ProviderExecution, message: UserMessageInput): Promise<SteeringResult>;
  /** Reads the context occupancy of an idle native session from the runtime's saved history; null when unknown. */
  readContext?(conversation: Conversation): Promise<ContextReading | null>;
  /** Forks a native session immediately (for providers like ACP with a `session/fork` RPC); null when unsupported. */
  forkSession?(conversation: Conversation): Promise<{ nativeConversationId: string } | null>;
  catalog(workspace: WorkspaceRef): Promise<ProviderCatalogResult>;
  close(): Promise<void>;
  /** Check the saved attempt again before submitting after asynchronous runtime setup. */
  start(execution: ProviderExecution, emit: EmitProviderUpdate, canStart?: () => boolean): Promise<void>;
  interrupt(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void>;
  forceInterrupt?(execution: ProviderExecution): Promise<void>;
  respond(execution: ProviderExecution, request: RuntimeRequest, response: RequestResponse, emit: EmitProviderUpdate): Promise<void>;
  reconcile(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void>;
}
export interface ProviderResolver {
  resolve(kind: ExecutionProvider["kind"], instanceId: string): ExecutionProvider;
}
