import { RefreshControl } from "react-native";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { routes } from "@/navigation/routes";
import { useNow } from "@/hooks/useNow";
import { useProviderUsage } from "@/hooks/useProviderUsage";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { LoadFailure } from "@/components/runtimes/LoadFailure";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { NavButton } from "@/components/common/NavButton";
import { StateView } from "@/components/common/StateView";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { ProviderUsageSection } from "@/components/usage/ProviderUsageSection";

/** How much of each provider's plan is used on this computer, and when the limits reset. */
export function UsageScreen({ runtimeId }: { runtimeId: string }) {
  const lookup = useRuntimeSession(runtimeId);
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const gate = capabilityGate(info, "providers.usage");
  const { state, refresh } = useProviderUsage(lookup.status === "ready" && gate.enabled ? lookup.session : null);
  const now = useNow();
  const refreshing = state.status === "ready" && state.refreshing;
  const value = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  return (
    <RuntimeScreen runtimeId={runtimeId} largeTitle title={() => "Usage"} subtitle={(runtime) => runtime.name}
      back={{ label: "Chat", fallbackHref: routes.runtime(runtimeId) }}
      trailing={() => gate.enabled ? <NavButton icon="refresh" label="Refresh" busy={refreshing} onPress={refresh} /> : null}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      {(runtime) => {
        if (info && !gate.enabled) return <Inset><Banner tone="neutral" title="Usage" message={gate.reason} /></Inset>;
        return (
          <>
            {state.status === "loading" ? <StateView kind="loading" message="Checking your plans…" /> : null}
            {state.status === "error" ? <LoadFailure snapshot={runtime.snapshot} title="Couldn't load usage" message={state.message} /> : null}
            {value && !value.providers.length ? <StateView kind="empty" icon="speedometer-outline" title="No usage to show"
              message="None of the providers on this computer report plan limits." /> : null}
            {value?.providers.map((usage) => <ProviderUsageSection key={usage.kind} usage={usage} now={now} />)}
          </>
        );
      }}
    </RuntimeScreen>
  );
}
