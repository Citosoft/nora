import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderAccount, ProviderLoginMethod } from "@shared/types/provider/account.types";
import type { AgentAccountsRequest, AgentAccountsResponse, SignInState } from "@shared/types/remote-access/agentAccounts.types";
import type { RemoteHostIdentity } from "./remoteRuntimes.types";

type Agent = Pick<NativeProvider, "kind" | "instanceId" | "label">;
type Computer = Pick<RemoteHostIdentity, "runtimeId" | "name">;

export interface SignInOnComputerOptions {
  send(request: AgentAccountsRequest): Promise<AgentAccountsResponse>;
  provider: Pick<NativeProvider, "kind" | "instanceId">;
  methodId?: string;
  /** Aborting abandons the sign-in there too. */
  signal: AbortSignal;
  onStarted(signInId: string): void;
  onState(state: SignInState): void;
  wait(delayMs: number): Promise<void>;
}
/** Who an agent on another computer is signed in as. */
export type RemoteAgentAccount =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; account: ProviderAccount; loginMethods: readonly ProviderLoginMethod[]; canSignIn: boolean };
export type AgentSignInView =
  | { status: "loading" }
  /** Several ways to sign in, and none picked yet. */
  | { status: "choosing"; methods: readonly ProviderLoginMethod[] }
  | SignInState;
export interface AgentSignInControl {
  view: AgentSignInView;
  /** A code that did not reach the computer. */
  codeError: string | null;
  choose(methodId: string): void;
  submitCode(code: string): Promise<void>;
  restart(): void;
}
export interface AgentSignInDialogProps { computer: Computer; agent: Agent; onClose(): void; onSignedIn?(): void }
export interface RemoteAgentsListProps { computer: Computer; agents: readonly Agent[] }
export interface RemoteAgentRowProps { computer: Computer; agent: Agent }
export interface SignInCodeFormProps { agentLabel: string; error: string | null; onSubmit(code: string): Promise<void> }
