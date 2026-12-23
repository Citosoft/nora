import { useState } from "react";
import { isIosWeb } from "@/platform/iosWeb";
import { usePreferences, usePreferencesLoaded } from "./usePreferences";

/** Whether to offer the native app to someone using the web app on an iPhone or iPad. Closing the offer is remembered. */
export function useIosAppOffer(): { visible: boolean; dismiss: () => void } {
  const [applies] = useState(isIosWeb);
  const loaded = usePreferencesLoaded();
  const { preferences, update } = usePreferences();
  return {
    visible: applies && loaded && !preferences.iosAppBannerDismissed,
    dismiss: () => void update((current) => ({ ...current, iosAppBannerDismissed: true }))
  };
}
