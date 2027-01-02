import type { ProviderAccount, ProviderLoginMethod } from "@shared/types/provider/account.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import type { AgentAccountsRequest, AgentAccountsResponse, SignInState } from "@shared/types/remote-access/agentAccounts.types";
import type { WorkspacesRequest, WorkspacesResponse } from "@shared/types/remote-access/workspaces.types";

export interface AgentRef { kind: ProviderKind; instanceId: string }
export type SendAgentRequest = (request: AgentAccountsRequest) => Promise<AgentAccountsResponse>;
export interface SignInOnComputerOptions {
  send: SendAgentRequest;
  provider: AgentRef;
  methodId?: string;
  /** Aborting abandons the sign-in there too. */
  signal: AbortSignal;
  onStarted(signInId: string): void;
  onState(state: SignInState): void;
  wait(delayMs: number): Promise<void>;
}
export interface CloneOnComputerOptions {
  send(request: WorkspacesRequest): Promise<WorkspacesResponse>;
  repository: string;
  parentPath: string;
  /** Aborting asks the computer to stop; the clone still ends in its own answer. */
  signal: AbortSignal;
  onProgress(detail: string): void;
  wait(delayMs: number): Promise<void>;
}
/** Who an agent on another computer is signed in as. */
export type AgentAccountView =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; account: ProviderAccount; loginMethods: readonly ProviderLoginMethod[]; canSignIn: boolean };
export type AgentSignInView =
  | { status: "loading" }
  /** Several ways to sign in, and none picked yet. */
  | { status: "choosing"; methods: readonly ProviderLoginMethod[] }
  | SignInState;
export interface AgentSignInSnapshot {
  view: AgentSignInView;
  /** A code that did not reach the computer. */
  codeError: string | null;
}
export interface AgentSignInDeps {
  send: SendAgentRequest;
  agent: AgentRef;
  wait(delayMs: number): Promise<void>;
  describeError(cause: unknown, fallback: string): string;
  onSignedIn(): void;
}
export interface AgentSignIn {
  getSnapshot(): AgentSignInSnapshot;
  subscribe(listener: () => void): () => void;
  /** Starts, or starts again. */
  start(): Promise<void>;
  choose(methodId: string): Promise<void>;
  submitCode(code: string): Promise<void>;
  stop(): void;
}
