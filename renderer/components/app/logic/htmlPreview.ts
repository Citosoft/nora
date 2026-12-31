import type { Element } from "hast";
import { HTML_PREVIEW_MAX_LENGTH, htmlPreviewSizeSchema } from "@shared/conversations/htmlPreview";

/** Shown until the page reports its own height; also the height a page sized to its viewport keeps. */
export const HTML_PREVIEW_INITIAL_HEIGHT = 400;
const MIN_HEIGHT = 48;
const MAX_HEIGHT = 640;

/** The source of a fenced `html` block, or null for any other `pre`. */
export function fencedHtml(pre: Element | undefined): string | null {
  const code = pre?.children[0];
  if (code?.type !== "element" || code.tagName !== "code") return null;
  const classes = code.properties.className;
  if (!Array.isArray(classes) || !classes.includes("language-html")) return null;
  const source = code.children.map((child) => child.type === "text" ? child.value : "").join("");
  return source.trim() && source.length <= HTML_PREVIEW_MAX_LENGTH ? source : null;
}

/** A finished page, rather than a snippet quoted as code or a page that is still streaming in. */
export function isCompleteHtmlPage(source: string): boolean {
  return /^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html|<html[\s>])/i.test(source) && /<\/html>\s*$/i.test(source);
}

/** The frame height for a size message from the page, or null when the message is something else. */
export function htmlPreviewHeight(message: unknown): number | null {
  const parsed = htmlPreviewSizeSchema.safeParse(message);
  return parsed.success ? Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(parsed.data.height))) : null;
}
