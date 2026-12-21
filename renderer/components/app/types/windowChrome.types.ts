import type { ReactNode } from "react";

export interface TitleBarControlsProps {
  useMacTitleBarChrome: boolean;
  isMaximized: boolean;
  iconToneClass: string;
}

export interface TitleBarRoleSwitcherProps {
  /** Shows only the icon when the title bar is short on room. */
  compact: boolean;
  iconToneClass: string;
}

export interface SetupWindowShellProps {
  children: ReactNode;
  /** Decorative layer filling the whole window, title bar included, behind the content. */
  backdrop?: ReactNode;
}
