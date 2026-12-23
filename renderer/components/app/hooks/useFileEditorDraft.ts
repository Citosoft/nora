import { createDraftBuffer } from "@/components/app/logic/draftBuffer";
import { clearPendingFileDraft, registerPendingFileDraft } from "@/components/app/logic/pendingFileDrafts";
import type { DraftBuffer } from "@/components/app/types/draftBuffer.types";
import type { UseFileEditorDraftArgs } from "@/components/app/types/fileEditorDraft.types";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Monaco owns the text while someone types. The tab state, which the whole shell renders from, catches up when typing
 * pauses, the editor loses focus, or the file is about to be saved, closed or switched.
 */
export function useFileEditorDraft({ editor, projectId, path, content, onChange }: UseFileEditorDraftArgs): void {
  const bufferRef = useRef<DraftBuffer | null>(null);
  const latest = useRef({ content, onChange });
  useLayoutEffect(() => { latest.current = { content, onChange }; });

  // Cleanup runs before `latest` moves to the next file and before Monaco swaps or disposes this file's model.
  useLayoutEffect(() => () => bufferRef.current?.flush(), [editor, projectId, path]);

  // A passive effect, so the Monaco wrapper has already switched to this path's model.
  useEffect(() => {
    if (!editor) return;
    const file = { projectId, path };
    let isReplacing = false;
    const read = (): string => editor.getModel()?.getValue() ?? latest.current.content;
    const replace = (text: string): void => {
      const model = editor.getModel();
      if (!model || model.getValue() === text) return;
      isReplacing = true;
      // An edit, unlike setValue, keeps the undo history.
      model.pushEditOperations(null, [{ range: model.getFullModelRange(), text, forceMoveMarkers: true }], () => null);
      model.pushStackElement();
      isReplacing = false;
    };
    const buffer = createDraftBuffer({
      value: latest.current.content,
      read,
      publish: (text) => { clearPendingFileDraft(file); latest.current.onChange(text); },
      replace: (text) => { clearPendingFileDraft(file); replace(text); }
    });
    const settle = (): string => { buffer.flush(); clearPendingFileDraft(file); return read(); };
    bufferRef.current = buffer;
    // A tab reopened on a kept model can hold older text than the tab does.
    replace(latest.current.content);

    const changes = editor.onDidChangeModelContent(() => {
      if (isReplacing) return;
      registerPendingFileDraft(file, settle);
      buffer.changed();
    });
    const blur = editor.onDidBlurEditorText(() => { settle(); });
    return () => {
      changes.dispose();
      blur.dispose();
      buffer.cancel();
      clearPendingFileDraft(file);
      bufferRef.current = null;
    };
  }, [editor, projectId, path]);

  useEffect(() => { bufferRef.current?.receive(content); }, [content]);
}
