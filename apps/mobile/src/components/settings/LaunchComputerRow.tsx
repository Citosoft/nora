import { useState } from "react";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import { usePreferences } from "@/hooks/usePreferences";
import { ActionSheet } from "@/components/common/ActionSheet";
import { ListRow } from "@/components/common/ListRow";

/** Which computer the app opens on; only a question when there is more than one. */
export function LaunchComputerRow({ runtimes }: { runtimes: readonly RuntimeDirectoryEntry[] }) {
  const { preferences, update } = usePreferences();
  const [open, setOpen] = useState(false);
  const chosen = runtimes.find((runtime) => runtime.installationId === preferences.defaultRuntimeId) ?? null;
  const choose = (runtimeId: string | null): void => void update((current) => ({ ...current, defaultRuntimeId: runtimeId }));
  return (
    <>
      <ListRow title="Open at launch" titleLines={1} value={chosen?.name ?? "Last used"} icon="enter-outline" accessory="chevron" onPress={() => setOpen(true)} />
      <ActionSheet visible={open} title="Open at launch" onClose={() => setOpen(false)}
        options={[{ label: "Last used computer", selected: !chosen, onPress: () => choose(null) },
          ...runtimes.map((runtime) => ({ label: runtime.name, selected: runtime === chosen, onPress: () => choose(runtime.installationId) }))]} />
    </>
  );
}
