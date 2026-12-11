import { useCallback } from "react";
import { useDialogDismiss } from "@/components/app/context/dialogDismissContext";
import { useOptionalSessionCenterPorts } from "./useSessionCenterPorts";

/** Opens Providers settings, dismissing any enclosing modal dialog first so Settings is not hidden behind it. */
export function useOpenProviderSettings(): (() => void) | undefined {
  const openProviderSettings = useOptionalSessionCenterPorts()?.providerSetup.openProviderSettings;
  const dismissDialog = useDialogDismiss();
  const handleOpen = useCallback(() => {
    dismissDialog?.();
    openProviderSettings?.();
  }, [dismissDialog, openProviderSettings]);
  return openProviderSettings ? handleOpen : undefined;
}
