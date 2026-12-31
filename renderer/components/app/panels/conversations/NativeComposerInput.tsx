import type { ComposerPaste } from "@/components/app/types/composerEditor.types";
import { flushSync } from "react-dom";
import { useComposerDraft } from "@/components/app/hooks/useComposerDraft";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { insertComposerToken } from "@/components/app/logic/composerTokens";
import { menuFilterForKey } from "@/components/app/logic/menuFilters";
import { ComposerSuggestionList } from "./ComposerSuggestionList";
import { ComposerSlashMenu } from "./ComposerSlashMenu";
import { useComposerSuggestions } from "@/components/app/hooks/useComposerSuggestions";
import { useComposerSlashCommands } from "@/components/app/hooks/useComposerSlashCommands";
import { formatSlashCommandInsertion } from "@/components/app/logic/slashCommands";
import type { SlashCommandFilterKind } from "@/components/app/types/composerSlashCommands.types";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";
import type { ComposerSuggestionOption } from "@/components/app/types/composerInput.types";
import { ComposerEditor } from "./ComposerEditor";
import { composerKeyAction, visiblePromptSuggestion } from "@/components/app/logic/promptSuggestion";
import type { NativeComposerInputProps } from "@/components/app/types/composerInput.types";
import type { PromptRecall } from "@/components/app/types/composerPrompts.types";
import { IDLE_PROMPT_RECALL, readPromptHistory, stepPromptRecall } from "@/components/app/logic/composer-prompts/promptHistory";
import { useKeybinding, useKeybindingLabel } from "@/components/app/hooks/useKeybindings";
import { keybindingMatchesEvent } from "@/components/app/logic/keybindings/keybindingMatching";
import { usePromptStash } from "@/components/app/hooks/usePromptStash";
import { ComposerStashMenu } from "./ComposerStashMenu";

export function NativeComposerInput({ layout = "thread", inputRef, value: savedValue, disabled, placeholder, suggestion, onChange: publishChange, onSubmit, onFiles, trailingAction, mentions, tagSource, issueSource, slashCommandSource }: NativeComposerInputProps) {
  const draft = useComposerDraft(savedValue, publishChange);
  const stashBinding = useKeybinding("stash-composer-prompt");
  const stashShortcutLabel = useKeybindingLabel("stash-composer-prompt");
  const value = draft.text;
  const onChange = draft.change;
  const submit = useRef(onSubmit);
  useLayoutEffect(() => { submit.current = onSubmit; }, [onSubmit]);
  const id = useId();
  const [dismissedRunId, setDismissedRunId] = useState<string | null>(null);
  const acceptedText = useRef<string | null>(null);
  const ghost = visiblePromptSuggestion(suggestion, value, disabled, dismissedRunId);
  const [pastes, setPastes] = useState<readonly ComposerPaste[]>([]);
  const [caret, setCaret] = useState(value.length);
  const [dismissedMention, setDismissedMention] = useState<string | null>(null);
  const [dismissedSlash, setDismissedSlash] = useState(false);
  const [slashKindFilter, setSlashKindFilter] = useState<SlashCommandFilterKind>("all");
  const [slashSearchQuery, setSlashSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [slashActiveIndex, setSlashActiveIndex] = useState(0);
  const pendingCaret = useRef<number | null>(null);
  const slash = useComposerSlashCommands({ value, caret, disabled, source: slashCommandSource, searchQuery: slashSearchQuery, kindFilter: slashKindFilter });
  const slashOpen = !!slash.token && !dismissedSlash;
  const slashMatches = slashOpen ? slash.entries : [];
  const suggestions = useComposerSuggestions({ value, pastes, caret, disabled, mentions, tagSource, issueSource });
  const mention = slashOpen ? null : suggestions.token;
  const open = !!mention && dismissedMention !== `${mention.trigger}:${mention.start}`;
  const matches = open ? suggestions.options : [];
  const listId = `${id}-mentions`;
  const slashListId = `${id}-slash-commands`;
  useEffect(() => { setActiveIndex(0); }, [mention?.trigger, mention?.start, mention?.query, suggestions.filter]);
  useEffect(() => { setSlashActiveIndex(0); }, [slash.token?.query, slashSearchQuery, slashKindFilter]);
  useEffect(() => {
    if (!slash.token) {
      setDismissedSlash(false);
      setSlashKindFilter("all");
      setSlashSearchQuery("");
    }
  }, [slash.token]);
  useLayoutEffect(() => {
    if (acceptedText.current === value) inputRef.current?.setSelectionRange(value.length, value.length);
    acceptedText.current = null;
    if (pendingCaret.current !== null) { inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current); pendingCaret.current = null; }
  }, [inputRef, value]);
  const pick = (option: ComposerSuggestionOption): void => {
    if (!mention) return;
    const next = insertComposerToken(value, mention, caret, option.insertText ?? `@${option.name}`);
    dismiss(); setDismissedMention(`${mention.trigger}:${mention.start}`);
    pendingCaret.current = next.caret; setCaret(next.caret); onChange(next.text); inputRef.current?.focus();
  };
  const pickSlash = (entry: SlashCommandEntry): void => {
    if (!slash.token) return;
    const next = insertComposerToken(value, slash.token, caret, formatSlashCommandInsertion(entry));
    dismiss(); setDismissedSlash(true); setSlashKindFilter("all"); setSlashSearchQuery("");
    pendingCaret.current = next.caret; setCaret(next.caret); onChange(next.text); inputRef.current?.focus();
  };
  const handleSlashSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (slashMatches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setSlashActiveIndex((index) => (index + (event.key === "ArrowDown" ? 1 : slashMatches.length - 1)) % slashMatches.length);
      return;
    }
    if (slashMatches.length && (event.key === "Enter" || event.key === "Tab") && !event.shiftKey) {
      event.preventDefault();
      pickSlash(slashMatches[Math.min(slashActiveIndex, slashMatches.length - 1)]);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setDismissedSlash(true);
      inputRef.current?.focus();
    }
  };
  const dismiss = (): void => { if (suggestion) setDismissedRunId(suggestion.runId); };
  const stash = usePromptStash();
  const recall = useRef<PromptRecall>(IDLE_PROMPT_RECALL);
  /** Swaps in a whole prompt (recalled or unstashed) with the caret at its end. */
  const replace = (text: string): void => {
    dismiss(); setDismissedMention(null); setDismissedSlash(false);
    pendingCaret.current = text.length; setCaret(text.length); onChange(text); inputRef.current?.focus();
  };
  return <div className="relative" onBlur={() => draft.flush()}>
    <span id={`${id}-label`} className="sr-only">Message Nora</span>
    {trailingAction}
    <ComposerEditor mentions={mentions} inputRef={inputRef} id={id} className={`px-2 ${layout === "chat" ? "min-h-14 resize-none" : "min-h-24 resize-y"} ${trailingAction ? "pr-10" : ""}`} value={value} disabled={disabled}
      aria-labelledby={`${id}-label`}
      aria-describedby={ghost ? `${id}-suggestion` : undefined} placeholder={ghost ? "" : placeholder}
      aria-autocomplete={mentions?.length || tagSource || issueSource || slashCommandSource ? "list" : undefined}
      aria-expanded={mentions?.length || tagSource || issueSource || slashCommandSource ? (slashOpen || open) : undefined}
      aria-controls={slashOpen ? slashListId : open ? listId : undefined}
      aria-activedescendant={slashOpen && slashMatches.length ? `${slashListId}-${Math.min(slashActiveIndex, slashMatches.length - 1)}` : matches.length ? `${listId}-${Math.min(activeIndex, matches.length - 1)}` : undefined}
      onCaretChange={setCaret} onPastesChange={setPastes}
      onFiles={onFiles ? (files) => { dismiss(); onFiles(files); } : undefined}
      onValueChange={(text, position) => { acceptedText.current = null; dismiss(); setCaret(position); setDismissedMention(null); setDismissedSlash(false); onChange(text); }}
      onKeyDown={(event) => {
        // While the slash-command menu is open, navigation and choosing keys belong to it rather than sending.
        if (slashOpen && !event.nativeEvent.isComposing) {
          const kind = menuFilterForKey(slash.filters, slashKindFilter, event);
          if (kind) { event.preventDefault(); setSlashKindFilter(kind); return; }
          if (slash.loading && event.key === "Enter" && !event.shiftKey) { event.preventDefault(); return; }
          if (slashMatches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setSlashActiveIndex((index) => (index + (event.key === "ArrowDown" ? 1 : slashMatches.length - 1)) % slashMatches.length);
            return;
          }
          if (slashMatches.length && (event.key === "Enter" || event.key === "Tab") && !event.shiftKey) {
            event.preventDefault();
            pickSlash(slashMatches[Math.min(slashActiveIndex, slashMatches.length - 1)]);
            return;
          }
          if (event.key === "Escape") { event.preventDefault(); setDismissedSlash(true); return; }
        }
        // While suggestions are open, navigation and choosing keys belong to them rather than sending.
        if (open && !event.nativeEvent.isComposing) {
          const filter = menuFilterForKey(suggestions.filters, suggestions.filter, event);
          if (filter) { event.preventDefault(); suggestions.setFilter(filter); return; }
          // Nothing to pick yet, or only because of the filter: Enter must not send the half-typed mention.
          if (!matches.length && (suggestions.loading || suggestions.filter !== "all") && event.key === "Enter" && !event.shiftKey) { event.preventDefault(); return; }
          if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setActiveIndex((index) => (index + (event.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
            return;
          }
          if (matches.length && (event.key === "Enter" || event.key === "Tab") && !event.shiftKey) { event.preventDefault(); pick(matches[Math.min(activeIndex, matches.length - 1)]); return; }
          if (event.key === "Escape") { event.preventDefault(); if (mention) setDismissedMention(`${mention.trigger}:${mention.start}`); return; }
        }
        const composing = event.nativeEvent.isComposing || event.keyCode === 229;
        if (!composing && keybindingMatchesEvent(stashBinding, event)) {
          event.preventDefault();
          const next = stash.toggle(value);
          if (next !== null) replace(next);
          return;
        }
        if (!composing && (event.key === "ArrowUp" || event.key === "ArrowDown") && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey
          && event.currentTarget.ownerDocument.getSelection()?.isCollapsed !== false) {
          const step = stepPromptRecall({ history: readPromptHistory(), recall: recall.current, text: value, caret, direction: event.key === "ArrowUp" ? "older" : "newer" });
          if (step) { event.preventDefault(); recall.current = step.recall; replace(step.text); return; }
        }
        const action = composerKeyAction({ key: event.key, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey,
          metaKey: event.metaKey, composing, hasSuggestion: !!ghost });
        if (!action) return;
        event.preventDefault();
        if (action === "accept-suggestion" && ghost) { acceptedText.current = ghost.text; dismiss(); onChange(ghost.text); }
        else if (action === "dismiss-suggestion") dismiss();
        else if (action === "submit") {
          flushSync(() => draft.flush());
          submit.current();
        }
      }} />
    <ComposerStashMenu entries={stash.entries} disabled={disabled} shortcut={stashShortcutLabel}
      onRestore={(entryId) => { const next = stash.restore(entryId, value); if (next !== null) replace(next); }} onRemove={stash.remove} />
    {slashOpen && (
      <ComposerSlashMenu
        id={slashListId}
        groups={slash.groups}
        filters={slash.filters}
        activeIndex={Math.min(slashActiveIndex, Math.max(0, slashMatches.length - 1))}
        kindFilter={slashKindFilter}
        searchQuery={slashSearchQuery}
        loading={slash.loading}
        message={slash.message}
        onRetry={slash.retry}
        onKindFilterChange={setSlashKindFilter}
        onSearchQueryChange={setSlashSearchQuery}
        onSearchKeyDown={handleSlashSearchKeyDown}
        onPick={pickSlash}
        onHover={setSlashActiveIndex}
      />
    )}
    {open && <ComposerSuggestionList label={suggestions.label} message={suggestions.message} loading={suggestions.loading} onRetry={suggestions.retry} id={listId} options={matches} filters={suggestions.filters} filter={suggestions.filter} grouped={suggestions.grouped} onFilter={suggestions.setFilter} activeIndex={Math.min(activeIndex, matches.length - 1)} onPick={pick} onHover={setActiveIndex} />}
    {ghost && <>
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-2 py-2 text-sm text-muted-foreground/60 ${trailingAction ? "pr-10" : ""}`}>
        {ghost.text}<kbd className="ml-2 inline-flex rounded border border-border/70 px-1 py-0.5 align-middle font-sans text-[9px] leading-none text-muted-foreground">Tab</kbd>
      </div>
      <span id={`${id}-suggestion`} role="status" className="sr-only">Suggested follow-up: {ghost.text} Press Tab to use this draft, or Escape to dismiss.</span>
    </>}
  </div>;
}
