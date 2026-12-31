import { snapComposerOffset } from "./composerContent";
import type { ComposerSuggestionOption } from "@/components/app/types/composerInput.types";
import type { ComposerPart, ComposerPaste, ComposerPillHost, ComposerSnapshot } from "@/components/app/types/composerEditor.types";

const REFERENCE_ATTRIBUTE = "data-composer-source";
const PASTE_COUNT = "data-composer-paste";

export function readComposerSnapshot(root: Node): ComposerSnapshot {
  const pastes: ComposerPaste[] = [];
  const text = readComposerText(root, pastes);
  return { text, pastes };
}

export function readComposerText(root: Node, pastes?: ComposerPaste[], offset = 0): string {
  if (root.nodeType === Node.TEXT_NODE) return root.textContent ?? "";
  if (root instanceof HTMLElement) {
    if (root.hasAttribute("data-composer-tail")) return "";
    const reference = root.getAttribute(REFERENCE_ATTRIBUTE);
    if (reference !== null) {
      const count = Number(root.getAttribute(PASTE_COUNT));
      if (pastes && count) pastes.push({ start: offset, end: offset + reference.length, count });
      return reference;
    }
    if (root.tagName === "BR") return "\n";
  }
  if (root.childNodes.length === 1 && root.firstChild instanceof HTMLElement && root.firstChild.tagName === "BR") return "";
  let text = "";
  let index = 0;
  for (const child of Array.from(root.childNodes)) {
    if (child instanceof HTMLElement && /^(DIV|P)$/.test(child.tagName) && index > 0) text += "\n";
    index++;
    text += readComposerText(child, pastes, offset + text.length);
  }
  return text;
}

function sourceOffset(root: HTMLElement, node: Node, offset: number): number {
  if (root.childNodes.length === 1 && root.firstChild?.nodeType === Node.TEXT_NODE) {
    return node === root ? (offset === 0 ? 0 : root.firstChild.textContent?.length ?? 0) : offset;
  }
  const prefix = root.ownerDocument.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(node, offset);
  return readComposerText(prefix.cloneContents()).length;
}

export function readComposerCaret(root: HTMLElement, textLength?: number): number {
  const selection = root.ownerDocument.getSelection();
  if (!selection?.focusNode || !root.contains(selection.focusNode)) return textLength ?? readComposerText(root).length;
  return sourceOffset(root, selection.focusNode, selection.focusOffset);
}

export function readComposerSelection(root: HTMLElement, length: number) {
  const selection = root.ownerDocument.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || !root.contains(range.commonAncestorContainer)) return { start: length, end: length };
  const start = sourceOffset(root, range.startContainer, range.startOffset);
  return { start, end: range.collapsed ? start : sourceOffset(root, range.endContainer, range.endOffset) };
}

/** Typing before a mounted pill shifts its source offset without recreating the portal. */
export function composerPillOffset(root: HTMLElement, host: HTMLElement): number {
  const prefix = root.ownerDocument.createRange();
  prefix.selectNodeContents(root);
  prefix.setEndBefore(host);
  return readComposerText(prefix.cloneContents()).length;
}

export function setComposerSelection(root: HTMLElement, start: number, end: number, mentions: readonly ComposerSuggestionOption[] = []): void {
  const { text, pastes } = readComposerSnapshot(root);
  const from = snapComposerOffset(text, start, mentions, pastes);
  const to = start === end ? from : snapComposerOffset(text, end, mentions, pastes);
  const range = root.ownerDocument.createRange();
  const locate = (target: number, isEnd: boolean): void => {
    let offset = 0;
    const visit = (parent: Node): boolean => {
      for (let index = 0; index < parent.childNodes.length; index++) {
        const node = parent.childNodes[index];
        const length = readComposerText(node).length;
        if (target <= offset + length) {
          if (node.nodeType === Node.TEXT_NODE) {
            if (isEnd) range.setEnd(node, target - offset); else range.setStart(node, target - offset);
          } else if (node instanceof HTMLElement && node.hasAttribute(REFERENCE_ATTRIBUTE)) {
            const position = index + (target > offset ? 1 : 0);
            if (isEnd) range.setEnd(parent, position); else range.setStart(parent, position);
          } else if (node.childNodes.length) return visit(node);
          else { if (isEnd) range.setEnd(parent, index); else range.setStart(parent, index); }
          return true;
        }
        offset += length;
      }
      return false;
    };
    if (!visit(root)) { if (isEnd) range.setEnd(root, root.childNodes.length); else range.setStart(root, root.childNodes.length); }
  };
  locate(from, false); locate(to, true);
  const selection = root.ownerDocument.getSelection();
  selection?.removeAllRanges(); selection?.addRange(range);
}

function needsTail(parts: readonly ComposerPart[]): boolean {
  const last = parts.at(-1);
  return last?.kind === "text" && last.source.endsWith("\n");
}

function pillLabel(part: Exclude<ComposerPart, { kind: "text" | "paste" }>): string {
  switch (part.kind) {
    case "issue": return `${part.reference.provider === "gitlab" ? "GitLab" : "GitHub"} issue #${part.reference.number}`;
    case "tag": return `${part.tag.kind === "model" ? "Model" : "Device"} ${part.tag.name}`;
    case "mention": return `Mention ${part.mention.name}`;
  }
}

export function writeComposerContent(root: HTMLElement, parts: readonly ComposerPart[]): ComposerPillHost[] {
  const fragment = root.ownerDocument.createDocumentFragment();
  const hosts: ComposerPillHost[] = [];
  for (const part of parts) {
    if (part.kind === "text") fragment.append(root.ownerDocument.createTextNode(part.source));
    else {
      const element = root.ownerDocument.createElement("span");
      element.contentEditable = "false";
      element.setAttribute(REFERENCE_ATTRIBUTE, part.source);
      element.className = "inline-block align-baseline select-all";
      if (part.kind === "paste") element.setAttribute(PASTE_COUNT, String(part.paste.count));
      else element.setAttribute("aria-label", pillLabel(part));
      fragment.append(element);
      hosts.push({ element, part });
    }
  }
  if (needsTail(parts)) {
    const tail = root.ownerDocument.createElement("br");
    tail.setAttribute("data-composer-tail", "");
    fragment.append(tail);
  }
  root.replaceChildren(fragment);
  return hosts;
}

/** Ordinary typing can keep its live DOM and selection when the existing reference hosts still match. */
export function composerProjectionMatches(root: HTMLElement, parts: readonly ComposerPart[]): boolean {
  if (Boolean(root.querySelector("[data-composer-tail]")) !== needsTail(parts)) return false;
  const expected = parts.filter((part) => part.kind !== "text");
  const actual = Array.from(root.querySelectorAll(`[${REFERENCE_ATTRIBUTE}]`));
  return actual.length === expected.length && actual.every((element, index) =>
    element.getAttribute(REFERENCE_ATTRIBUTE) === expected[index].source && element.hasAttribute(PASTE_COUNT) === (expected[index].kind === "paste"));
}

export function replaceComposerSelection(root: HTMLElement, text: string): void {
  const selection = root.ownerDocument.getSelection();
  const selected = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const range = selected && root.contains(selected.commonAncestorContainer) ? selected : root.ownerDocument.createRange();
  if (range !== selected) { range.selectNodeContents(root); range.collapse(false); }
  range.deleteContents();
  const inserted = root.ownerDocument.createTextNode(text);
  range.insertNode(inserted);
  range.setStart(inserted, text.length); range.collapse(true);
  selection?.removeAllRanges(); selection?.addRange(range);
}
