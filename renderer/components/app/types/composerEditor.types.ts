import type { HTMLAttributes, RefObject } from "react";
import type { ComposerSuggestionOption } from "./composerInput.types";
import type { ComposerTag } from "@shared/types/conversation/composerTags.types";
import type { IssueReference } from "./forge-items/issue.types";

/** Offsets use DOM string indices. The displayed count uses Unicode code points. */
export interface ComposerPaste { start: number; end: number; count: number; }
export interface ComposerSnapshot { text: string; pastes: readonly ComposerPaste[]; }

export type ComposerPart =
  | { kind: "paste"; source: string; paste: ComposerPaste }
  | { kind: "text"; source: string }
  | { kind: "issue"; source: string; reference: IssueReference }
  | { kind: "tag"; source: string; tag: ComposerTag }
  | { kind: "mention"; source: string; mention: ComposerSuggestionOption };
export interface ComposerEditorHandle { focus(): void; setSelectionRange(start: number, end: number): void; }
export interface ComposerPillHost { element: HTMLSpanElement; part: Exclude<ComposerPart, { kind: "text" }>; }
export interface ComposerEditorProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "onInput" | "onPaste"> {
  inputRef?: RefObject<ComposerEditorHandle | null>;
  value: string;
  disabled: boolean;
  placeholder: string;
  onValueChange(value: string, caret: number): void;
  onCaretChange?(caret: number): void;
  onPastesChange?(pastes: readonly ComposerPaste[]): void;
  onFiles?(files: readonly File[]): void;
  mentions?: readonly ComposerSuggestionOption[];
}

export interface ComposerHistory { values: ComposerSnapshot[]; index: number; }

export interface ComposerPillProps {
  part: ComposerPillHost["part"];
  disabled: boolean;
  onRemove(): void;
}
