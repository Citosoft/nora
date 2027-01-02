import type { AgentAccountView, AgentRef } from "@shared/types/remote-access/client/computerWork.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { readAgentAccount } from "@shared/remote-access/client/agentAccount";
import { useSessionResource } from "./useSessionResource";

const never = (): boolean => false;

/** Who an agent is signed in as on a computer. */
export function useAgentAccount(session: RuntimeSession, agent: AgentRef): { view: AgentAccountView; refresh: () => void } {
  const { state, refresh } = useSessionResource(session, (client) => readAgentAccount((request) => client.agentAccounts(request), agent),
    { key: `agent/${agent.kind}/${agent.instanceId}`, isAffectedBy: never });
  return { refresh, view: state.status === "ready" ? state.value : state.status === "error" ? { status: "error", message: state.message } : { status: "loading" } };
}
