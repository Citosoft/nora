import type { ProviderUsageResponse } from "@shared/types/remote-access/runtimeApi.types";
import type { SessionResource } from "@/types/loadState.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useSessionResource } from "./useSessionResource";

const never = (): boolean => false;

/** Plan usage for every provider on a computer. It has no live events; the computer itself limits how often providers are asked. */
export function useProviderUsage(session: RuntimeSession | null): SessionResource<ProviderUsageResponse> {
  return useSessionResource(session, (client) => client.providerUsage(), { key: "provider-usage", isAffectedBy: never });
}
