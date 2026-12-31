import type { Software, SoftwareRequest } from "@shared/types/software-updates/software.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { ConversationEndpoint } from "@main/types/execution/endpoint.types";
import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { ConversationEventPage } from "@shared/types/conversation/queries.types";
import type { AgentAccountsRequest, AgentAccountsResponse } from "@shared/types/remote-access/agentAccounts.types";
import type { WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import type { BotAllowanceRequest, BotAllowanceResponse } from "@shared/types/remote-access/botAllowance.types";
import type { BotDefinitionsRequest, BotDefinitionsResponse } from "@shared/types/remote-access/botDefinitions.types";
import type { ComputerRoutinesRequest, ComputerRoutinesResponse } from "@shared/types/remote-access/botRoutines.types";
import type { WorkspacesRequest, WorkspacesResponse } from "@shared/types/remote-access/workspaces.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

export interface RemoteEndpoint extends ConversationEndpoint {
  /** The computer's workspaces, providers and bots as they are now. */
  boot(): Promise<NativeBoot>;
  /** Reads and updates Nora and the providers on the computer. */
  software(request: SoftwareRequest): Promise<Software>;
  /** Reads and signs in the computer's agents. */
  agentAccounts(request: AgentAccountsRequest): Promise<AgentAccountsResponse>;
  /** Creates, changes and deletes the computer's bots. */
  botDefinitions(request: BotDefinitionsRequest): Promise<BotDefinitionsResponse>;
  /** Says how long a server's bots may work, and hears how many it has. */
  setBotAllowance(request: BotAllowanceRequest): Promise<BotAllowanceResponse>;
  /** Reads, edits and starts the routines that run on the computer. */
  routines(request: ComputerRoutinesRequest): Promise<ComputerRoutinesResponse>;
  /** Finds folders on the computer and adds workspaces there. */
  workspaces(request: WorkspacesRequest): Promise<WorkspacesResponse>;
  /** Uses the files, Git and terminals of its workspaces. */
  workbench(request: WorkbenchRequest): Promise<WorkbenchResponse>;
  dispose(): void;
}
export interface RemoteEndpointOptions {
  /** Shown in errors, so the user knows which computer a problem is on. */
  name(): string;
  session: RuntimeSession;
  /** Called after this computer changes the bots there. */
  onBotsChanged?(): void;
}

export interface EventBufferQuery { conversationId?: string; after: number; limit?: number; excludeItems?: boolean }
/** Recently streamed events, so views following a busy thread do not each make a request per update. */
export interface EventBuffer {
  /** The newest event received. */
  cursor(): number;
  /** Forgets everything: only events after `cursor` will be known from here on. */
  restart(cursor: number): void;
  push(events: readonly ConversationEvent[]): void;
  /** Null when the buffer cannot answer exactly as the owning computer would. */
  page(query: EventBufferQuery): ConversationEventPage | null;
}
