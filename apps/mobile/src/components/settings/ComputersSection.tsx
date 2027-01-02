import { router } from "expo-router";
import { layout } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { AddServerRow } from "@/components/add-server/AddServerRow";
import { LaunchComputerRow } from "./LaunchComputerRow";

/** Each computer's own settings, and how to add or manage them. */
export function ComputersSection() {
  const { state } = useRuntimeDirectory();
  const runtimes = state.status === "ready" ? state.value.runtimes : [];
  return (
    <ListSection header="Computers" separatorInset={layout.rowIconInset}>
      {runtimes.map((runtime) => <ListRow key={runtime.installationId} title={runtime.name} titleLines={1} icon="desktop-outline" accessory="chevron"
        accessibilityHint="Opens this computer's settings" onPress={() => router.push(routes.runtimeSettings(runtime.installationId))} />)}
      {runtimes.length > 1 ? <LaunchComputerRow runtimes={runtimes} /> : null}
      {runtimes.length ? <ListRow title="Manage computers" icon="options-outline" accessory="chevron" onPress={() => router.push(routes.computers)} /> : null}
      <ListRow title="Connect a computer" icon="add-circle-outline" accessory="chevron" onPress={() => router.push(routes.help("connect-computer"))} />
      <AddServerRow />
    </ListSection>
  );
}
