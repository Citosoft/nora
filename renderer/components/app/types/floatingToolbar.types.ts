import type { ReactNode } from "react";

export type FloatingPanelToolbarProps = {
  ariaLabel: string;
  /** Vertical positioning class; defaults to "top-3". Override when CSS rules control top offset. */
  positionClassName?: string;
  dataClearance?: string;
  children: ReactNode;
};
