import type { ExecutionHost } from "@main/execution/host";
import type { AgentAccountsRequest, AgentAccountsResponse, SignInState } from "@shared/types/remote-access/agentAccounts.types";

/** Lets the account's other devices sign in the agents on this computer. */
export interface AgentAccounts {
  handle(request: AgentAccountsRequest): Promise<AgentAccountsResponse>;
  /** Abandons any sign-in still under way. */
  close(): void;
}
export interface AgentAccountsDeps {
  host: Pick<ExecutionHost, "environmentId" | "account" | "canSignIn" | "signIn">;
  nextId(): string;
  timeoutMs: number;
}
export interface AgentSignIn {
  agent: string;
  state: SignInState;
  controller: AbortController;
  submitCode(code: string): void;
}
