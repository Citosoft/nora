import { useMemo } from "react";
import { parseMarkdown } from "@/markdown/parseMarkdown";
import { MarkdownBlocks } from "./MarkdownBlocks";

/** Safe Markdown for agent replies: parsed into a small block model, rendered with native views (never HTML). */
export function Markdown({ text }: { text: string }) {
  return <MarkdownBlocks blocks={useMemo(() => parseMarkdown(text), [text])} />;
}
