import { Redirect, router } from "expo-router";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { routes } from "@/navigation/routes";
import { launchRuntime } from "@/state/launchRuntime";
import { useNow } from "@/hooks/useNow";
import { usePreferences, usePreferencesLoaded } from "@/hooks/usePreferences";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { NavButton } from "@/components/common/NavButton";
import { Screen } from "@/components/common/Screen";
import { StateView } from "@/components/common/StateView";
import { DirectoryNotices } from "@/components/runtimes/DirectoryNotices";
import { SetupHelp } from "@/components/runtimes/SetupHelp";

/** Goes straight to a new chat on the computer in use. It only stays on screen while computers load, or when there are none. */
export function LaunchScreen() {
  const directory = useRuntimeDirectory();
  const { preferences } = usePreferences();
  const preferencesLoaded = usePreferencesLoaded();
  const now = useNow();
  const view = directory.state.status === "ready" ? directory.state.value : null;
  const runtime = view && preferencesLoaded ? launchRuntime(view.runtimes, preferences) : null;
  if (runtime) return <Redirect href={routes.runtime(runtime.installationId)} />;
  return (
    <Screen title="Nora" trailing={<NavButton icon="settings-outline" label="Settings" onPress={() => router.push(routes.settings)} />}>
      <DirectoryNotices directory={directory} now={now} />
      {view && view.runtimes.length === 0 ? (
        <>
          <StateView kind="empty" icon="desktop-outline" title="No computers yet" message={`Turn on ${NORA_RELAY_NAME} in Nora Desktop and your computer appears here.`} />
          <SetupHelp />
        </>
      ) : null}
    </Screen>
  );
}
