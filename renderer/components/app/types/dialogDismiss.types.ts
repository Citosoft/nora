import type { ReactNode } from "react";

export interface DialogDismissProviderProps {
  /** Closes the enclosing modal dialog before navigating to a lower-layer surface like Settings. */
  onDismiss: () => void;
  children: ReactNode;
}
