import { router } from "expo-router";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { layout } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { ThreadPreferences } from "./ThreadPreferences";

export function ComputerSettings({ runtime, runtimeId }: { runtime: ConnectedRuntime; runtimeId: string }) {
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const settings = capabilityGate(info, "settings.manage");
  return <>
    <ListSection separatorInset={layout.rowIconInset}>
      <ListRow title="Agents" icon="sparkles-outline" accessory="chevron" accessibilityHint="Sign in, install and update agents" onPress={() => router.push(routes.agents(runtimeId))} />
      <ListRow title="Projects" icon="folder-outline" accessory="chevron" onPress={() => router.push(routes.projects(runtimeId))} />
      <ListRow title="Usage" icon="speedometer-outline" accessory="chevron" onPress={() => router.push(routes.usage(runtimeId))} />
      <ListRow title="Bots" icon="people-outline" accessory="chevron" onPress={() => router.push(routes.bots(runtimeId))} />
    </ListSection>
    {settings.enabled ? <ThreadPreferences session={runtime.session} />
      : <Inset><Banner tone="neutral" title="Computer settings" message={settings.reason} /></Inset>}
  </>;
}
