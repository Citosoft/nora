import type { ComposerPaste } from "@/components/app/types/composerEditor.types";
import type { ComposerTokenRange, ComposerToken, ComposerSuggestionOption, ComposerInsertion } from "@/components/app/types/composerInput.types";

const QUERY_MAX = 40;

/** Options whose name starts with the query come first, then names containing it; a query with a space must match a name with one.
 * Dots and hyphens count as spaces, so "opus 5.6" finds "claude-opus-5-6". */
export function matchMentions(options: readonly ComposerSuggestionOption[], query: string): ComposerSuggestionOption[] {
  const plain = (text: string): string => text.toLocaleLowerCase().replace(/[.-]/g, " ");
  const wanted = plain(query);
  const name = (option: ComposerSuggestionOption): string => plain(option.name);
  return [...options.filter((option) => name(option).startsWith(wanted)),
    ...options.filter((option) => !name(option).startsWith(wanted) && name(option).includes(wanted))];
}

/** Only a token at a word boundary may open suggestions; completed references and URLs cannot. */
export function activeComposerToken(text: string, caret: number, trigger: "@" | "#", pastes: readonly ComposerPaste[] = []): ComposerToken | null {
  const start = caret > 0 ? text.lastIndexOf(trigger, caret - 1) : -1;
  if (start < 0 || caret - start - 1 > QUERY_MAX) return null;
  if (pastes.some((paste) => start >= paste.start && start < paste.end)) return null;
  if (start > 0 && !/[\s([{]/.test(text[start - 1])) return null;
  const query = text.slice(start + 1, caret);
  if (trigger === "#" ? /[\r\n@#()[\]<>`"]/.test(query) : /[\r\n]/.test(query)) return null;
  return { start, query, trigger };
}

export function insertComposerToken(text: string, token: ComposerTokenRange, caret: number, inserted: string): ComposerInsertion {
  const after = text.slice(caret).replace(/^ /, "");
  return { text: `${text.slice(0, token.start)}${inserted} ${after}`, caret: token.start + inserted.length + 1 };
}
