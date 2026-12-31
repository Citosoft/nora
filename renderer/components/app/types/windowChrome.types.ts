import type { ReactNode } from "react";

export type RendererPlatform = "darwin" | "win32" | "linux";

export interface PlatformNavigatorLike {
  platform?: string;
  userAgentData?: {
    platform?: string;
  };
}

export type ResolvedWindowCornerStyle = "native" | "css" | "square";

export interface TitleBarControlsProps {
  useMacTitleBarChrome: boolean;
  isMaximized: boolean;
  isFullScreen?: boolean;
  hasRoundedCorners?: boolean;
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
