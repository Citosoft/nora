import type { BotMemoryEntry } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

export interface BotMemoryState {
  notes: readonly BotMemoryEntry[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  refresh(): Promise<boolean>;
  add(text: string, workspaceId: string | null): Promise<boolean>;
  update(id: string, text: string, workspaceId?: string | null): Promise<boolean>;
  remove(id: string): Promise<boolean>;
}
export type BotMemoryScope =
  | { kind: "all"; workspaces: readonly NativeWorkspace[]; currentWorkspace: NativeWorkspace | null }
  | { kind: "workspace"; workspace: NativeWorkspace };
export interface BotMemoryScopeOption { value: string; label: string; }
export interface BotMemorySectionProps { botId: string; botName: string; scope: BotMemoryScope; disabled: boolean; }
export interface BotMemoryNoteProps {
  text: string;
  scope: string;
  workspaceId: string | null;
  scopeOptions: readonly BotMemoryScopeOption[];
  source: string;
  disabled: boolean;
  onSave(text: string, workspaceId: string | null): Promise<boolean>;
  onRemove(): void;
}
