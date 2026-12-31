import { useCallback, useMemo } from "react";
import { LoaderCircle, RotateCcw, Save } from "lucide-react";
import { useAppMonacoTheme } from "@/components/app/hooks/useAppMonacoTheme";
import { useWindowKeybinding } from "@/components/app/hooks/useKeybindings";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";
import { useWorkspaceSessionPanelData } from "@/components/app/context/workspaceSessionPanelContext";
import { APP_MONACO_THEME } from "@/components/app/logic/appMonacoTheme";
import { codeEditorOptions } from "@/components/app/logic/codeEditorOptions";
import { resolveFileEditorMonacoTheme, resolveMonacoLanguageId } from "@/components/app/logic/fileEditorMonaco";
import { settleFileText } from "@/components/app/logic/pendingFileDrafts";
import { draftKey, isEdited } from "@/components/app/logic/remote-workbench/documents";
import { CodeEditor } from "@/components/app/panels/file-editor/CodeEditor";
import { FileEditorFloatingToolbar } from "@/components/app/panels/file-editor/FileEditorFloatingToolbar";
import type { RemoteFileViewProps } from "@/components/app/types/remoteWorkbench.types";
import { Button } from "@/components/ui/button";

/** A file on another computer: edited here, and saved there only while it has not changed there meanwhile. */
export function RemoteFileView({ remote, document }: RemoteFileViewProps) {
  const { runtimeId, workspaceId, workbench, online } = remote;
  const { id, path, content, draft, saving, error } = document;
  const { appSettings, resolvedTheme } = useWorkspaceSessionPanelData();
  const theme = resolveFileEditorMonacoTheme(appSettings?.fileEditorThemeId ?? "default", resolvedTheme);
  const visible = usePaneVisible();
  const edited = isEdited(document);
  const key = useMemo(() => draftKey(runtimeId, workspaceId, id), [runtimeId, workspaceId, id]);
  const canSave = online && !saving && content?.kind === "text";
  const save = useCallback(() => {
    if (visible && canSave) void workbench.saveFile(workspaceId, id, settleFileText(key, draft));
  }, [visible, canSave, workbench, workspaceId, id, key, draft]);
  useWindowKeybinding("save-document", save);
  const registerTheme = useAppMonacoTheme(theme === APP_MONACO_THEME);
  const options = useMemo(() => codeEditorOptions(!online), [online]);
  const reload = (): void => {
    if (!edited || window.confirm(`Discard your edits to "${path}" and read it again?`)) void workbench.reloadFile(workspaceId, id);
  };
  return <div className="flex h-full min-h-0 flex-1 flex-col bg-card">
    {error && <div role="alert" className="flex shrink-0 items-center gap-3 border-b border-destructive/30 bg-destructive/5 px-4 py-2 text-xs">
      <p className="min-w-0 flex-1">{error}</p>
      <Button variant="outline" size="sm" className="h-7 text-xs" disabled={!online} onClick={reload}>Reopen</Button>
    </div>}
    <div className="file-viewer relative min-h-0 flex-1">
      <FileEditorFloatingToolbar pathName={path} isDirty={edited} clearance="content">
        {content?.kind === "text" && edited && <>
          <Button variant="ghost" size="icon" className="size-7" aria-label="Discard edits" tooltip="Discard edits" disabled={!online || saving} onClick={reload}><RotateCcw className="size-3.5" aria-hidden="true" /></Button>
          <Button variant="ghost" size="icon" className="size-7" aria-label="Save" tooltip="Save" disabled={!canSave} onClick={save}>
            {saving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Save className="size-3.5" aria-hidden="true" />}</Button>
        </>}
      </FileEditorFloatingToolbar>
      <div className="h-full min-h-0 overflow-hidden bg-card">
        {content?.kind === "text" ? <CodeEditor {...key} modelPath={`nora-remote://${runtimeId}/${encodeURIComponent(id)}/${encodeURI(path)}`} language={resolveMonacoLanguageId(path)} theme={theme}
          content={draft} options={options} beforeMount={registerTheme} onMount={() => {}} onChange={(text) => workbench.editFile(workspaceId, id, text)} />
        : content?.kind === "image" ? <div className="flex h-full items-center justify-center bg-muted/20 p-6"><img src={`data:${content.mimeType};base64,${content.data}`} alt={path} className="max-h-full max-w-full rounded-lg object-contain shadow-lg" /></div>
        : <div role="status" className="flex h-full items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
          {content?.reason ?? (error ? null : <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading file contents…</>)}</div>}
      </div>
    </div>
  </div>;
}
