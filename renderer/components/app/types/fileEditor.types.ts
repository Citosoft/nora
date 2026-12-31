export type FileEditorAgentSendTarget = {
  id: string;
  label: string;
};

export type MarkdownEditorTabView = "preview" | "edit" | "hybrid";

/** What the floating file toolbar must clear at the top of the viewer: nothing, or a view's sticky headings. */
export type FileEditorToolbarClearance = "content" | "sticky-header";

export interface FileEditorFloatingToolbarProps {
  pathName: string;
  isDirty: boolean;
  clearance: FileEditorToolbarClearance;
  children?: import("react").ReactNode;
}
