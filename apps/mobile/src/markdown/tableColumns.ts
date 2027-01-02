import type { InlineNode } from "@/types/markdown.types";

const CHARACTER_WIDTH = 8.5;
const CELL_PADDING = 24;
const MIN_WIDTH = 72;
const MAX_WIDTH = 240;

function textLength(nodes: readonly InlineNode[]): number {
  return nodes.reduce((length, node) => length + ("children" in node ? textLength(node.children) : node.text.length), 0);
}

/**
 * A width for each column, from its longest cell. Rows are laid out apart from each other, so without shared widths their cells
 * would not line up, and a cell measured in a shrinking bubble could wrap one letter per line.
 */
export function tableColumnWidths(rows: readonly (readonly InlineNode[][])[]): number[] {
  const columns = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: columns }, (_, column) => {
    const longest = Math.max(0, ...rows.map((row) => textLength(row[column] ?? [])));
    return Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest * CHARACTER_WIDTH + CELL_PADDING)));
  });
}
