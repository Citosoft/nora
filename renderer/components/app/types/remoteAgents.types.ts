import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { AgentSignInSnapshot } from "@shared/types/remote-access/client/computerWork.types";
import type { RemoteHostIdentity } from "./remoteRuntimes.types";

type Agent = Pick<NativeProvider, "kind" | "instanceId" | "label">;
type Computer = Pick<RemoteHostIdentity, "runtimeId" | "name">;

export interface AgentSignInControl extends AgentSignInSnapshot {
  choose(methodId: string): void;
  submitCode(code: string): Promise<void>;
  restart(): void;
}
export interface AgentSignInDialogProps { computer: Computer; agent: Agent; onClose(): void; onSignedIn?(): void }
export interface RemoteAgentsListProps { computer: Computer; agents: readonly Agent[] }
export interface RemoteAgentRowProps { computer: Computer; agent: Agent }
export interface SignInCodeFormProps { agentLabel: string; error: string | null; onSubmit(code: string): Promise<void> }
