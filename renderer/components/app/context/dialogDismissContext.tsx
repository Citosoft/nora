import { createContext, useContext } from "react";
import type { DialogDismissProviderProps } from "@/components/app/types/dialogDismiss.types";

const DialogDismissContext = createContext<(() => void) | null>(null);

/** Lets nested controls (such as "Open Providers") dismiss a higher-z-index dialog before opening Settings. */
export function DialogDismissProvider({ onDismiss, children }: DialogDismissProviderProps) {
  return <DialogDismissContext.Provider value={onDismiss}>{children}</DialogDismissContext.Provider>;
}

export function useDialogDismiss(): (() => void) | null {
  return useContext(DialogDismissContext);
}
