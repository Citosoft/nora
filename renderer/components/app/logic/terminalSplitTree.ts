import type { TerminalPaneNode, TerminalSplitDirection } from "@/components/app/types/terminalSplitTree.types";

export function createTerminalLeaf(terminalId: string): TerminalPaneNode {
  return { kind: "leaf", terminalId };
}

export function listTerminalPaneIds(node: TerminalPaneNode): string[] {
  if (node.kind === "leaf") return [node.terminalId];
  return [...listTerminalPaneIds(node.first), ...listTerminalPaneIds(node.second)];
}

export function containsTerminalPane(node: TerminalPaneNode, terminalId: string): boolean {
  if (node.kind === "leaf") return node.terminalId === terminalId;
  return containsTerminalPane(node.first, terminalId) || containsTerminalPane(node.second, terminalId);
}

/** Splits the leaf matching `targetTerminalId` into a side-by-side (horizontal) or top-bottom (vertical) pair. */
export function splitTerminalPane(
  node: TerminalPaneNode,
  targetTerminalId: string,
  newTerminalId: string,
  direction: TerminalSplitDirection,
  splitId: string
): TerminalPaneNode {
  if (node.kind === "leaf") {
    if (node.terminalId !== targetTerminalId) return node;
    return {
      kind: "split",
      id: splitId,
      direction,
      first: node,
      second: { kind: "leaf", terminalId: newTerminalId }
    };
  }
  const first = splitTerminalPane(node.first, targetTerminalId, newTerminalId, direction, splitId);
  if (first !== node.first) return { ...node, first };
  const second = splitTerminalPane(node.second, targetTerminalId, newTerminalId, direction, splitId);
  if (second !== node.second) return { ...node, second };
  return node;
}

/** Removes `targetTerminalId` from a split tree, promoting its sibling. Returns null if the tree becomes empty. */
export function closeTerminalPane(node: TerminalPaneNode, targetTerminalId: string): TerminalPaneNode | null {
  if (node.kind === "leaf") {
    return node.terminalId === targetTerminalId ? null : node;
  }
  const first = closeTerminalPane(node.first, targetTerminalId);
  const second = closeTerminalPane(node.second, targetTerminalId);
  if (!first && !second) return null;
  if (!first) return second;
  if (!second) return first;
  if (first === node.first && second === node.second) return node;
  return { ...node, first, second };
}

/** Removes any terminal IDs that are no longer live, collapsing single-child splits. */
export function pruneTerminalSplitTree(node: TerminalPaneNode, liveTerminalIds: ReadonlySet<string>): TerminalPaneNode | null {
  if (node.kind === "leaf") {
    return liveTerminalIds.has(node.terminalId) ? node : null;
  }
  const first = pruneTerminalSplitTree(node.first, liveTerminalIds);
  const second = pruneTerminalSplitTree(node.second, liveTerminalIds);
  if (!first && !second) return null;
  if (!first) return second;
  if (!second) return first;
  if (first === node.first && second === node.second) return node;
  return { ...node, first, second };
}
