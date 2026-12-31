import type { ForgeWorkItemSummary } from "@shared/appTypes";
import type { ComposerEditorHandle, ComposerPaste } from "./composerEditor.types";
import type { ComposerSlashCommandSource } from "./composerSlashCommands.types";
import type { ReactNode, RefObject } from "react";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { MenuFilter } from "./menuFilter.types";
import type { ModelCatalogDeps } from "./modelPicker.types";

export interface PromptSuggestion { runId: string; text: string; }
export interface ComposerKeyInput {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  composing: boolean;
  hasSuggestion: boolean;
}
export type ComposerKeyAction = "accept-suggestion" | "dismiss-suggestion" | "submit" | null;
export interface NativeComposerInputProps {
  layout?: "thread" | "chat";
  trailingAction?: ReactNode;
  inputRef: RefObject<ComposerEditorHandle | null>;
  value: string;
  disabled: boolean;
  placeholder: string;
  suggestion: PromptSuggestion | null;
  onFiles?(files: readonly File[]): void;
  onChange(text: string): void;
  onSubmit(): void;
  /** People the user can @mention here, such as a group chat's members; absent turns mentions off. */
  mentions?: readonly ComposerSuggestionOption[];
  /** Offers the user's devices and models after "@" too. */
  tagSource?: ComposerTagSource;
  issueSource?: ComposerIssueSource;
  slashCommandSource?: ComposerSlashCommandSource;
}
export interface ComposerSuggestionOption { id: string; name: string; detail?: string; icon: ReactNode; insertText?: string; kind?: MentionKind; }
/** What "@" can offer. */
export type MentionKind = "bot" | "member" | "device" | "model";
export type MentionFilterId = "all" | MentionKind;
/** Where the devices and models offered after "@" come from. */
export interface ComposerTagSource { client: ModelCatalogDeps["client"]; workspace: WorkspaceRef; providers: readonly NativeProvider[]; }
export interface ComposerIssueSource { projectId: string; read(): Promise<ForgeWorkItemSummary[]>; }
export interface ComposerSuggestionsInput { pastes: readonly ComposerPaste[]; value: string; caret: number; disabled: boolean; mentions?: readonly ComposerSuggestionOption[]; tagSource?: ComposerTagSource; issueSource?: ComposerIssueSource; }
export interface ComposerToken extends ComposerTokenRange { trigger: "@" | "#"; }
export interface ComposerTokenRange { start: number; query: string; }
export interface ComposerInsertion { text: string; caret: number; }
export interface ComposerSuggestionListProps { label: string; message?: string; loading?: boolean; onRetry?(): void; id: string; options: readonly ComposerSuggestionOption[]; activeIndex: number;
  /** Empty when everything on offer is one kind. */
  filters: readonly MenuFilter<MentionFilterId>[]; filter: MentionFilterId; onFilter(filter: MentionFilterId): void;
  /** Whether options are in kind order, so each kind gets a heading. */
  grouped: boolean;
  onPick(option: ComposerSuggestionOption): void; onHover(index: number): void; }

/** Local editing buffer; external replacements supersede pending edits. */
export interface ComposerDraftBuffer {
  edit(text: string): void;
  receive(text: string): void;
  flush(): void;
  dispose(): void;
}
export interface ComposerDraftBufferDeps {
  value: string;
  publish(text: string): void;
  display(text: string): void;
}
