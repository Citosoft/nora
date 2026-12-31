import type { ComposerSuggestionOption } from "./composerInput.types";

export type MarkdownRendererLinkClickHandler = (href: string) => void;
export interface MarkdownRendererProps {
  children: string;
  className?: string;
  allowHtml?: boolean;
  /** For agents' replies: safe inline HTML, and fenced `html` blocks with a sandboxed live preview. */
  renderHtml?: boolean;
  showLinkIcons?: boolean;
  mentions?: readonly ComposerSuggestionOption[];
  /** Defaults to opening web links in the user's browser. */
  onLinkClick?: MarkdownRendererLinkClickHandler;
}
