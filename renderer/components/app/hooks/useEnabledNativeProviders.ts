import { useMemo } from "react";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { enabledNativeProviders } from "@/components/app/logic/enabledProviders";

/** Enabled runtime providers from the current native boot state, optionally narrowed to specific provider kinds. */
export function useEnabledNativeProviders(providerKinds?: readonly ProviderKind[]): NativeProvider[] {
  const { boot } = useNativeRuntimePorts();
  const agentCatalog = useOptionalSessionCenterPorts()?.providerSetup.agentCatalog;
  return useMemo(() => {
    const enabled = enabledNativeProviders(boot.providers, agentCatalog);
    return providerKinds ? enabled.filter((entry) => providerKinds.includes(entry.kind)) : enabled;
  }, [boot.providers, agentCatalog, providerKinds]);
}
