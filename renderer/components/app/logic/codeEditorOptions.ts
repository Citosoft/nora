import type { editor } from "monaco-editor";

/** How code looks and behaves in every file editor. */
export const codeEditorOptions = (readOnly: boolean): editor.IStandaloneEditorConstructionOptions => ({
  automaticLayout: true,
  minimap: { enabled: false },
  fontSize: 12,
  scrollBeyondLastLine: false,
  wordWrap: "on",
  smoothScrolling: true,
  cursorBlinking: "smooth",
  // Top padding starts the first lines below the floating file toolbar.
  padding: { top: 56, bottom: 16 },
  renderLineHighlight: "gutter",
  renderValidationDecorations: "off",
  // No hint kinds are configured, so these would be empty but still cost a TypeScript pass on every keystroke.
  inlayHints: { enabled: "off" },
  tabSize: 2,
  readOnly
});
