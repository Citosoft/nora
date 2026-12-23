import { useFileEditorDraft } from "@/components/app/hooks/useFileEditorDraft";
import type { CodeEditorProps } from "@/components/app/types/fileEditorDraft.types";
import type { OnMount } from "@monaco-editor/react";
import Editor from "@monaco-editor/react";
import { LoaderCircle } from "lucide-react";
import type { editor } from "monaco-editor";
import { useState } from "react";

/** Monaco for one file at a time, kept uncontrolled so a keystroke does not re-render the app. */
export function CodeEditor({ projectId, path, modelPath, language, theme, content, options, beforeMount, onMount, onChange }: CodeEditorProps) {
  const [instance, setInstance] = useState<editor.IStandaloneCodeEditor | null>(null);
  useFileEditorDraft({ editor: instance, projectId, path, content, onChange });
  const handleMount: OnMount = (editorInstance, monaco) => {
    setInstance(editorInstance);
    onMount(editorInstance, monaco);
  };

  return (
    <Editor
      beforeMount={beforeMount}
      path={modelPath}
      language={language}
      defaultValue={content}
      theme={theme}
      onMount={handleMount}
      options={options}
      loading={
        <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" />
          Loading editor...
        </div>
      }
    />
  );
}
