import { usePreferences } from "@/hooks/usePreferences";
import { useIosAppOffer } from "@/hooks/useIosAppOffer";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { InstallHint } from "@/components/runtimes/InstallHint";
import { PushPrompt } from "./PushPrompt";

/** One-time offers above a new chat; each stays away for good once answered. */
export function StartNotices() {
  const { preferences, update } = usePreferences();
  const directory = useRuntimeDirectory();
  // The iPhone app is the better offer, so the Home Screen hint waits until that one is closed.
  const iosAppOffer = useIosAppOffer();
  const linked = directory.state.status === "ready" ? directory.state.value.runtimes.length : 0;
  return (
    <>
      {!iosAppOffer.visible && !preferences.installHintDismissed ? <InstallHint onDismiss={() => void update((current) => ({ ...current, installHintDismissed: true }))} /> : null}
      <PushPrompt dismissed={preferences.pushPromptDismissed} linkedComputers={linked}
        onDismiss={() => void update((current) => ({ ...current, pushPromptDismissed: true }))} />
    </>
  );
}
