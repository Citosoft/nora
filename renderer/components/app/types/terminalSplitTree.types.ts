export type TerminalSplitDirection = "horizontal" | "vertical";

export type TerminalPaneNode =
  | { kind: "leaf"; terminalId: string }
  | { kind: "split"; id: string; direction: TerminalSplitDirection; first: TerminalPaneNode; second: TerminalPaneNode };
