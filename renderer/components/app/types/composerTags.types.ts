import type { ComposerTag } from "@shared/types/conversation/composerTags.types";

export interface ComposerTagOption { tag: ComposerTag; detail: string; insertText: string; }
export interface ComposerTagPillProps { tag: ComposerTag; }
export interface ComposerTagIconProps extends ComposerTagPillProps { className?: string; }
