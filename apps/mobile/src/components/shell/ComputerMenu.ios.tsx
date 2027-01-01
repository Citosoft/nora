import { router } from "expo-router";
import { Button, Section, Text, Toggle } from "@expo/ui/swift-ui";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import { describeReachability } from "@shared/remote-access/client/probeRuntime";
import type { ComputerMenuProps } from "@/types/computerMenu.types";
import { menuSymbols } from "@/config/menuSymbols";
import { routes } from "@/navigation/routes";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { useRuntimeReachability } from "@/hooks/useRuntimeReachability";
import { NativeMenu } from "@/components/common/NativeMenu";

const openedBySystem = (): void => undefined;

/** The workspace a new chat runs in, every linked computer with its live status, and the pages about them. */
export function ComputerMenu({ currentRuntimeId, workspace, label, onPick, children }: ComputerMenuProps) {
  const { state } = useRuntimeDirectory();
  const note = state.status === "loading" ? "Finding your computers…" : state.status === "error" ? state.message : null;
  return (
    <NativeMenu label={label} trigger={children(openedBySystem, false)}>
      {workspace && workspace.workspaces.length > 1 ? (
        <Section title="Start the chat in">
          {workspace.workspaces.map(({ id, name }) => <Toggle key={id} label={name} isOn={id === workspace.selected?.id} onIsOnChange={() => workspace.onSelect(id)} />)}
        </Section>
      ) : null}
      <Section title={note ?? "Computers"}>
        {state.status === "ready" ? state.value.runtimes.map((runtime) => (
          <ComputerItem key={runtime.installationId} runtime={runtime} current={runtime.installationId === currentRuntimeId} onPick={onPick} />
        )) : null}
      </Section>
      <Section>
        <Button label="Dashboard" systemImage={menuSymbols["grid-outline"]} onPress={() => router.push(routes.dashboard)} />
        <Button label="Usage" systemImage={menuSymbols["speedometer-outline"]} onPress={() => router.push(routes.usage(currentRuntimeId))} />
        <Button label="Computer settings" systemImage={menuSymbols["settings-outline"]} onPress={() => router.push(routes.runtimeSettings(currentRuntimeId))} />
        <Button label="All computers" systemImage={menuSymbols["desktop-outline"]} onPress={() => router.push(routes.computers)} />
        <Button label="App settings" systemImage={menuSymbols["options-outline"]} onPress={() => router.push(routes.settings)} />
      </Section>
    </NativeMenu>
  );
}

function ComputerItem({ runtime, current, onPick }: { runtime: RuntimeDirectoryEntry; current: boolean; onPick: (runtimeId: string) => void }) {
  const { reachability } = useRuntimeReachability(runtime);
  return (
    <Toggle isOn={current} onIsOnChange={() => { if (!current) onPick(runtime.installationId); }}>
      <Text>{runtime.name}</Text>
      <Text>{describeReachability(reachability)}</Text>
    </Toggle>
  );
}
