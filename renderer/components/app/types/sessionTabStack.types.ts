import type { ReactNode } from "react";

export interface SessionTabStackProps { children: ReactNode; className?: string; }
export interface SessionTabPaneProps {
  /** Hidden panes retain their DOM and scroll position but cannot receive input or focus. */
  visible: boolean;
  deferMount?: boolean;
  /** False frees a hidden pane's React tree (and DOM); it mounts again, fresh, once retained or visible. Defaults to true. */
  retained?: boolean;
  children: ReactNode;
  className?: string;
}
