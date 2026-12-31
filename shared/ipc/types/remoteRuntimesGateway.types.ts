import type { AgentAccountsRequest, AgentAccountsResponse } from "@shared/types/remote-access/agentAccounts.types";
import type { WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import type { BotDefinitionsRequest, BotDefinitionsResponse } from "@shared/types/remote-access/botDefinitions.types";
import type { ComputerRoutinesRequest, ComputerRoutinesResponse } from "@shared/types/remote-access/botRoutines.types";
import type { WorkspacesRequest, WorkspacesResponse } from "@shared/types/remote-access/workspaces.types";
import type { NativeBoot } from "./personalizationGateway.types";
import type { RemoteTerminalAction, RemoteTerminalUpdate, RemoteRuntimesRequest, RemoteRuntimesView, RemoteServersRequest, ServerSetupOutcome } from "@shared/types/remote-access/remoteRuntimes.types";

export interface RemoteRuntimesBridge {
  request(input: RemoteRuntimesRequest): Promise<RemoteRuntimesView>;
  /** The workspaces, providers and bots of a connected computer, under its own ID; rejects while it cannot be reached. */
  boot(runtimeId: string): Promise<NativeBoot>;
  /** Creates, changes and deletes a connected computer's bots; rejects with a message for the user. */
  botDefinitions(runtimeId: string, request: BotDefinitionsRequest): Promise<BotDefinitionsResponse>;
  /** Reads, edits and starts the routines that run on a connected computer; rejects with a message for the user. */
  routines(runtimeId: string, request: ComputerRoutinesRequest): Promise<ComputerRoutinesResponse>;
  /** Finds folders on a connected computer and adds workspaces there; rejects with a message for the user. */
  workspaces(runtimeId: string, request: WorkspacesRequest): Promise<WorkspacesResponse>;
  /** Uses the files, Git and terminals of a connected computer; rejects with a message for the user. */
  workbench(runtimeId: string, request: WorkbenchRequest): Promise<WorkbenchResponse>;
  /** Follows or types into one of its terminals; `watch` answers with the output already known. */
  terminal(runtimeId: string, terminalId: string, action: RemoteTerminalAction): Promise<string>;
  onTerminal(listener: (update: RemoteTerminalUpdate) => void): () => void;
  /** Reads and signs in the agents on a connected computer; rejects with a message for the user. */
  agentAccounts(runtimeId: string, request: AgentAccountsRequest): Promise<AgentAccountsResponse>;
  /** Adds, installs or updates a server over SSH, or cancels that; rejects with a message for the user. */
  setUpServer(input: RemoteServersRequest): Promise<ServerSetupOutcome>;
  /** Called with the whole view whenever the list or a connection changes; returns an unsubscribe function. */
  onChanged(listener: (view: RemoteRuntimesView) => void): () => void;
}
