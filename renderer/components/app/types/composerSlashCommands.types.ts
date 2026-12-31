import type { KeyboardEvent } from "react";
import type { SlashCommandEntry, SlashCommandKind } from "@shared/types/conversation/slashCommands.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import type { ComposerTokenRange } from "./composerInput.types";
import type { MenuFilter } from "./menuFilter.types";

export type SlashCommandFilterKind = "all" | SlashCommandKind;

export interface SlashCommandGroup {
  kind: SlashCommandKind;
  label: string;
  entries: readonly SlashCommandEntry[];
  /** Starting flat index of this group within the flattened menu entries list. */
  startIndex: number;
}

export interface SlashCommandCounts {
  all: number;
  command: number;
  skill: number;
  agent: number;
}

export interface ComposerSlashCommandSource {
  conversationId?: string;
  providerKind: ProviderKind;
  instanceId?: string;
  workspacePath: string;
  nativeConversationId?: string | null;
  read(): Promise<SlashCommandEntry[]>;
}

export interface ComposerSlashCommandsInput {
  value: string;
  caret: number;
  disabled: boolean;
  source?: ComposerSlashCommandSource;
  searchQuery?: string;
  kindFilter?: SlashCommandFilterKind;
}

export interface ComposerSlashCommandsState {
  token: ComposerTokenRange | null;
  entries: readonly SlashCommandEntry[];
  groups: readonly SlashCommandGroup[];
  filters: readonly MenuFilter<SlashCommandFilterKind>[];
  loading: boolean;
  message?: string;
  retry?: () => void;
}

export interface ComposerSlashMenuProps {
  id: string;
  groups: readonly SlashCommandGroup[];
  filters: readonly MenuFilter<SlashCommandFilterKind>[];
  activeIndex: number;
  kindFilter: SlashCommandFilterKind;
  searchQuery: string;
  loading?: boolean;
  message?: string;
  onRetry?(): void;
  onKindFilterChange(kind: SlashCommandFilterKind): void;
  onSearchQueryChange(query: string): void;
  onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>): void;
  onPick(entry: SlashCommandEntry): void;
  onHover(index: number): void;
}
