import type { ReactNode } from "react";

/**
 * Elements the title bar lines itself up with: the main content column it aligns its divider and tabs to,
 * the slot the workspace session tab row renders into, and the optional leading slot on the sidebar side
 * of the divider when there is room for it.
 */
export type TitleBarLayoutValue = {
  backSlot: HTMLElement | null;
  setBackSlot: (element: HTMLElement | null) => void;
  leadingSlot: HTMLElement | null;
  setLeadingSlot: (element: HTMLElement | null) => void;
  tabSlot: HTMLElement | null;
  setTabSlot: (element: HTMLElement | null) => void;
  contentColumn: HTMLElement | null;
  setContentColumn: (element: HTMLElement | null) => void;
};

export type TitleBarLayoutProviderProps = {
  children: ReactNode;
};
