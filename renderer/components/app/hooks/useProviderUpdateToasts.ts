import { useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { createProviderUpdateEntries, readUpdateNotices, selectDismissedNotices, setProviderUpdateStatus } from "@/components/app/logic/providerUpdateEntries";
import { buildProviderUpdateFailedToast, buildProviderUpdateToast } from "@/components/app/logic/providerUpdateToast";
import type {
  ProviderUpdateEntry,
  UseProviderUpdateToastsArgs,
  UseProviderUpdateToastsResult
} from "@/components/app/types/providerUpdateToasts.types";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

/**
 * Stacks one toast per outdated provider on this computer, once per app launch. Providers whose toast is dismissed
 * without updating stay listed for the sidebar indicator until they are updated or this launch ends.
 */
export function useProviderUpdateToasts({ showToast, dismissToast }: UseProviderUpdateToastsArgs): UseProviderUpdateToastsResult {
  const store = useSoftwareUpdatesStore();
  const software = useSyncExternalStore(store.subscribe, () => store.snapshot().computers.get(null)?.software ?? null);
  const [entries, setEntries] = useState<ProviderUpdateEntry[]>([]);
  const hasShown = useRef(false);

  const startUpdate = useCallback((toolId: string): void => {
    setEntries((current) => setProviderUpdateStatus(current, toolId, "updating"));
    store.updateProviders(null, [toolId]);
  }, [store]);

  useEffect(() => {
    if (!software || hasShown.current) return;
    hasShown.current = true;
    const notices = readUpdateNotices(software);
    setEntries(createProviderUpdateEntries(notices));
    for (const notice of notices) {
      const toastId = showToast({
        ...buildProviderUpdateToast(notice, () => {
          dismissToast(toastId);
          startUpdate(notice.toolId);
        }),
        // Fires for the dismiss button, swipe and auto-close, but not for the Update action above.
        onDismissed: () => setEntries((current) => setProviderUpdateStatus(current, notice.toolId, "dismissed"))
      });
    }
  }, [dismissToast, showToast, software, startUpdate]);

  // An update started here has nowhere else on screen to say that it failed.
  useEffect(() => {
    for (const { notice, status } of entries) {
      if (status !== "updating") continue;
      const update = software?.providers.find(({ id }) => id === notice.toolId)?.update;
      if (update?.status !== "failed") continue;
      showToast(buildProviderUpdateFailedToast(notice, update.message));
      setEntries((current) => current.filter((entry) => entry.notice.toolId !== notice.toolId));
    }
  }, [entries, showToast, software]);

  const dismissedNotices = useMemo(() => selectDismissedNotices(entries, software), [entries, software]);
  return { dismissedNotices, updateProvider: startUpdate };
}
