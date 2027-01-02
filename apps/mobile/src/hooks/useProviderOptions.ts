import type { ProviderOptionsResponse } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useSessionResource } from "./useSessionResource";

const never = (): boolean => false;

/** The agents and models one workspace can use. `problem` says why there are none to choose from. */
export function useProviderOptions(session: RuntimeSession | null, projectId: string | null) {
  const { state, refresh } = useSessionResource<ProviderOptionsResponse>(projectId ? session : null,
    (client) => client.providerOptions(projectId!), { key: `providers/${projectId}`, isAffectedBy: never });
  const data = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const providers = data?.providers.flatMap((entry) => entry.result.status === "available" ? [{ label: entry.label, catalog: entry.result.catalog }] : []) ?? [];
  const unavailable = data?.providers.find((entry) => entry.result.status === "unavailable")?.result;
  /** Said when the wanted agent is not among `providers`. */
  const missing = unavailable?.status === "unavailable" ? unavailable.failure.message : "No models are available. Check your provider setup on this computer.";
  const problem = state.status === "loading" ? "Loading models…" : state.status === "error" ? state.message : providers.length ? null : missing;
  return { providers, defaultBinding: data?.defaultBinding ?? null, problem, missing, refresh };
}
