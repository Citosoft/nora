import type { ClipboardEvent } from "react";
import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { ComposerPill } from "./ComposerPill";
import { replaceComposerRange, samePastes, updateComposerText } from "@/components/app/logic/composerPastes";
import { adjacentComposerPill, moveComposerHistory, recordComposerHistory, splitComposerContent } from "@/components/app/logic/composerContent";
import {
  composerPillOffset, composerProjectionMatches, readComposerCaret, readComposerSelection, readComposerSnapshot, readComposerText,
  replaceComposerSelection, setComposerSelection, writeComposerContent
} from "@/components/app/logic/composerEditorDom";
import type { ComposerEditorProps, ComposerHistory, ComposerPillHost, ComposerSnapshot } from "@/components/app/types/composerEditor.types";

/** Native editing owns input and IME; drafts stay plain text while local undo also remembers paste ranges. */
export function ComposerEditor({ inputRef, value, disabled, placeholder, onValueChange, onCaretChange, onPastesChange, onFiles, mentions, autoFocus, className, onKeyDown, ...props }: ComposerEditorProps) {
  const element = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const nativeSnapshot = useRef<ComposerSnapshot | null>(null);
  const restoreCaret = useRef<number | null>(null);
  const [history, setHistory] = useState<ComposerHistory>(() => ({ values: [{ text: value, pastes: [] }], index: 0 }));
  const snapshot = history.values[history.index];
  // Only an external clear (send, discard) forgets undo history. Deleting the last pill is undoable.
  if (snapshot.text !== value) {
    const replacement = updateComposerText(snapshot, value);
    setHistory(value ? recordComposerHistory(history, replacement) : { values: [replacement], index: 0 });
  }
  const [hosts, setHosts] = useState<ComposerPillHost[]>([]);
  useLayoutEffect(() => { if (autoFocus) element.current?.focus(); }, [autoFocus]);
  useImperativeHandle(inputRef, () => ({ focus: () => element.current?.focus(), setSelectionRange: (start, end) => {
    if (element.current) setComposerSelection(element.current, start, end, mentions);
  } }), [mentions]);
  useLayoutEffect(() => {
    const root = element.current;
    if (!root || composing.current) return;
    const current = nativeSnapshot.current ?? readComposerSnapshot(root);
    nativeSnapshot.current = null;
    const parts = splitComposerContent(value, mentions, snapshot.pastes);
    const requested = restoreCaret.current;
    restoreCaret.current = null;
    if (current.text === value && samePastes(current.pastes, snapshot.pastes) && composerProjectionMatches(root, parts)) {
      setHosts((previous) => previous.every((host) => root.contains(host.element)) ? previous : previous.filter((host) => root.contains(host.element)));
      if (requested !== null) setComposerSelection(root, requested, requested, mentions);
      return;
    }
    const focused = root.ownerDocument.activeElement === root;
    const caret = requested ?? (focused ? readComposerCaret(root, current.text.length) : value.length);
    setHosts(writeComposerContent(root, parts));
    if (focused) setComposerSelection(root, caret, caret, mentions);
  }, [value, mentions, snapshot]);
  useLayoutEffect(() => { onPastesChange?.(snapshot.pastes); }, [onPastesChange, snapshot.pastes]);
  const edit = (next: ComposerSnapshot, caret: number, restore = true): void => {
    if (restore) restoreCaret.current = caret;
    setHistory(recordComposerHistory(history, next));
    onValueChange(next.text, caret);
  };
  const remove = (start: number, end: number): void => {
    element.current?.focus();
    edit(replaceComposerRange(snapshot, start, end), start);
  };
  const change = (): void => {
    const root = element.current;
    if (!root || composing.current) return;
    const next = readComposerSnapshot(root);
    if (next.text === "" && root.childNodes.length) {
      root.replaceChildren(); setHosts([]); setComposerSelection(root, 0, 0);
    }
    if (next.text !== value) nativeSnapshot.current = next;
    edit(next, readComposerCaret(root, next.text.length), false);
  };
  const copy = (event: ClipboardEvent<HTMLDivElement>, cut: boolean): void => {
    const selection = event.currentTarget.ownerDocument.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", readComposerText(selection.getRangeAt(0).cloneContents()));
    if (cut && !disabled) { replaceComposerSelection(event.currentTarget, ""); change(); }
  };
  return <div {...props} ref={element} role="textbox" aria-multiline="true" aria-disabled={disabled} tabIndex={disabled ? -1 : 0} contentEditable={!disabled} suppressContentEditableWarning
    data-placeholder={placeholder} className={cn("max-h-72 w-full overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-transparent py-2 text-sm leading-6 focus-visible:outline-none empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]",
      disabled && "cursor-not-allowed opacity-50", className)}
    onInput={change} onSelect={() => { if (element.current) onCaretChange?.(readComposerCaret(element.current)); }}
    onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; change(); }}
    onKeyDown={(event) => {
      if (event.target !== event.currentTarget) return;
      if (disabled) { event.preventDefault(); return; }
      if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      const selection = event.currentTarget.ownerDocument.getSelection();
      if (!event.ctrlKey && !event.metaKey && !event.altKey && selection?.isCollapsed && (event.key === "Backspace" || event.key === "Delete")) {
        const next = adjacentComposerPill(value, readComposerCaret(event.currentTarget), event.key === "Backspace" ? -1 : 1, mentions, snapshot.pastes);
        if (next) { event.preventDefault(); remove(next.start, next.end); return; }
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.key.toLowerCase() === "z" || event.key.toLowerCase() === "y")) {
        event.preventDefault();
        const direction = event.shiftKey || event.key.toLowerCase() === "y" ? 1 : -1;
        const next = moveComposerHistory(history, direction);
        if (next.index === history.index) return;
        setHistory(next);
        const { text } = next.values[next.index];
        restoreCaret.current = text.length;
        onValueChange(text, text.length);
        return;
      }
      onKeyDown?.(event);
      if (!event.defaultPrevented && event.key === "Enter") {
        event.preventDefault(); replaceComposerSelection(event.currentTarget, "\n"); change();
      }
    }}
    onCopy={(event) => copy(event, false)} onCut={(event) => copy(event, true)}
    onDrop={(event) => {
      if (event.dataTransfer.files.length) return;
      event.preventDefault();
      if (!disabled) { replaceComposerSelection(event.currentTarget, event.dataTransfer.getData("text/plain")); change(); }
    }}
    onPaste={(event) => {
      event.preventDefault();
      if (disabled) return;
      const files = Array.from(event.clipboardData.files);
      if (files.length && onFiles) { onFiles(files); return; }
      const source = event.clipboardData.getData("text/plain");
      if (!source) return;
      const { start, end } = readComposerSelection(event.currentTarget, value.length);
      edit(replaceComposerRange(snapshot, start, end, source), start + source.length);
    }}>
    {hosts.map(({ part, element: host }) => createPortal(<ComposerPill part={part} disabled={disabled} onRemove={() => {
      const root = element.current;
      if (!root || disabled) return;
      const start = composerPillOffset(root, host);
      remove(start, start + part.source.length);
    }} />, host))}
  </div>;
}
