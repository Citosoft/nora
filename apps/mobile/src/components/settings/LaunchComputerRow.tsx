import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import { usePreferences } from "@/hooks/usePreferences";
import { ListRow } from "@/components/common/ListRow";
import { OptionsMenu } from "@/components/common/OptionsMenu";

/** Which computer the app opens on; only a question when there is more than one. */
export function LaunchComputerRow({ runtimes }: { runtimes: readonly RuntimeDirectoryEntry[] }) {
  const { preferences, update } = usePreferences();
  const chosen = runtimes.find((runtime) => runtime.installationId === preferences.defaultRuntimeId) ?? null;
  const choose = (runtimeId: string | null): void => void update((current) => ({ ...current, defaultRuntimeId: runtimeId }));
  const value = chosen?.name ?? "Last used";
  return (
    <OptionsMenu label={`Open at launch, ${value}`} title="Open at launch"
      options={[{ label: "Last used computer", selected: !chosen, onPress: () => choose(null) },
        ...runtimes.map((runtime) => ({ label: runtime.name, selected: runtime === chosen, onPress: () => choose(runtime.installationId) }))]}>
      {(open) => <ListRow title="Open at launch" titleLines={1} value={value} icon="enter-outline" accessory="chevron" onPress={open} />}
    </OptionsMenu>
  );
}
