import type { MarkdownBlock } from "@/types/markdown.types";

/** Whether any block scrolls sideways, and so needs a container with a width of its own. */
export function hasSidewaysContent(blocks: readonly MarkdownBlock[]): boolean {
  return blocks.some((block) => block.kind === "table" || block.kind === "code");
}
