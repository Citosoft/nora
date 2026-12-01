import type { ReactNode } from "react";

export type WorkspaceHubTone = "default" | "attention";

export interface WorkspaceHubStat {
  id: string;
  label: string;
  value: number;
  hint: string;
  tone?: WorkspaceHubTone;
}

export interface WorkspaceHubCountEntry {
  key: string;
  label: string;
  count: number;
}

export interface WorkspaceHubShortcutItem {
  id: string;
  label: string;
  hint?: string;
  count?: number;
  icon: ReactNode;
  onSelect(): void;
}

export interface WorkspaceHubStatGridProps {
  stats: readonly WorkspaceHubStat[];
}

export interface WorkspaceHubBreakdownCardProps {
  id: string;
  title: string;
  entries: readonly WorkspaceHubCountEntry[];
  showInitials?: boolean;
  /** Use monospace font for technical identifiers like branch names. Defaults to true when initials are off. */
  mono?: boolean;
}

export interface WorkspaceHubShortcutsProps {
  id: string;
  title: string;
  items: readonly WorkspaceHubShortcutItem[];
}
