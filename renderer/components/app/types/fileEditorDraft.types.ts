import type { BeforeMount, OnMount } from "@monaco-editor/react";
import type { editor } from "monaco-editor";

export interface UseFileEditorDraftArgs {
  editor: editor.IStandaloneCodeEditor | null;
  projectId: string;
  path: string;
  content: string;
  onChange: (value: string) => void;
}

export interface CodeEditorProps {
  projectId: string;
  path: string;
  modelPath: string;
  language: string;
  theme: string;
  content: string;
  options: editor.IStandaloneEditorConstructionOptions;
  beforeMount: BeforeMount;
  onMount: OnMount;
  onChange: (value: string) => void;
}
