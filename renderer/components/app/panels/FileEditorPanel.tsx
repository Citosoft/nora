import { useWindowKeybinding } from "@/components/app/hooks/useKeybindings";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { handoffThread } from "@/components/app/logic/thread-workspace/handoff";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { useAppMonacoTheme } from "@/components/app/hooks/useAppMonacoTheme";
import { APP_MONACO_THEME } from "@/components/app/logic/appMonacoTheme";
import { useFileEditorMonacoWorkspaceSupport } from "@/components/app/hooks/useFileEditorMonacoWorkspaceSupport";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { joinWorkspacePath } from "@/components/app/logic/appUtils";
import { normalizeBrowserUrl } from "@/components/app/logic/browserTabs";
import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import {
  buildWorkspaceMarkdownLink,
  resolveWorkspaceMarkdownLinkTarget
} from "@/components/app/logic/markdownLinkTargets";
import {
  dataTransferDeclaresWorkspaceRelativePath,
  readWorkspaceRelativePathFromDataTransfer
} from "@/components/app/logic/workspacePathDrag";
import { isWorkspaceNoteMarkdownPath, isWorkspaceSpecMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import { resolveDefaultMarkdownView, resolveMarkdownPreviewContent } from "@/components/app/logic/fileEditorMarkdownView";
import type { MarkdownEditorTabView } from "@/components/app/types/fileEditor.types";
import {
  buildMonacoModelPath,
  configureMonacoTypeScript,
  resolveFileEditorMonacoTheme,
  resolveMonacoLanguageId
} from "@/components/app/logic/fileEditorMonaco";
import { codeEditorOptions } from "@/components/app/logic/codeEditorOptions";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";
import { CodeEditor } from "@/components/app/panels/file-editor/CodeEditor";
import { ExternalFilePlaceholder } from "@/components/app/panels/file-editor/ExternalFilePlaceholder";
import { DelimitedTableView } from "@/components/app/panels/file-editor/DelimitedTableView";
import { FileEditorFloatingToolbar } from "@/components/app/panels/file-editor/FileEditorFloatingToolbar";
import { FileEditorViewToggle } from "@/components/app/panels/file-editor/FileEditorViewToggle";
import { delimiterForFile } from "@shared/text/delimited";
import type { DelimitedFileView, FileEditorViewOption } from "@/components/app/types/delimitedText.types";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { FileEditorPanelProps } from "@/components/app/types/component.types";
import { cn } from "@/lib/utils";
import { resolveWorkspaceFileViewKind } from "@shared/workspaceFileViewKind";
import type { BeforeMount, Monaco, OnMount } from "@monaco-editor/react";
import { AlertCircle, Columns2, Eye, FileText, Image as ImageIcon, LoaderCircle, PencilLine, Table2, X } from "lucide-react";
import type { editor } from "monaco-editor";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent } from "react";

type FileEditorPanelContextProps = Partial<FileEditorPanelProps>;

function getMultiSelectionText(ed: editor.ICodeEditor): string | null {
  const model = ed.getModel();
  if (!model) {
    return null;
  }
  const selections = ed.getSelections();
  if (!selections?.length) {
    return null;
  }
  const parts: string[] = [];
  for (const range of selections) {
    if (range.isEmpty()) {
      continue;
    }
    parts.push(model.getValueInRange(range));
  }
  if (parts.length === 0) {
    return null;
  }
  return parts.join("\n");
}

const MARKDOWN_VIEWS: readonly FileEditorViewOption<MarkdownEditorTabView>[] = [
  { value: "preview", label: "Preview", icon: Eye }, { value: "hybrid", label: "Split", icon: Columns2 }, { value: "edit", label: "Edit", icon: PencilLine }
];
const DELIMITED_VIEWS: readonly FileEditorViewOption<DelimitedFileView>[] = [
  { value: "table", label: "Table", icon: Table2 }, { value: "text", label: "Text", icon: FileText }
];

export function FileEditorPanel(props: FileEditorPanelContextProps) {
  const native = useNativeRuntimePorts();
  const sessionData = useWorkspaceSessionPanelData();
  const sessionActions = useWorkspaceSessionPanelActions();
  const { sessionSurface } = useSessionCenterPorts();
  const sessionFileEditorState = sessionSurface.fileEditorState;
  const sessionAppSettings = sessionData.appSettings;
  const tabs = props.tabs ?? sessionFileEditorState?.tabs ?? [];
  const activePath = props.activePath ?? sessionFileEditorState?.activePath ?? "";
  const showTabStrip = props.showTabStrip ?? true;
  const resolvedTheme = props.resolvedTheme ?? sessionData.resolvedTheme;
  const fileEditorThemeId = props.fileEditorThemeId ?? sessionAppSettings?.fileEditorThemeId ?? "default";
  const agentSendTargets = props.agentSendTargets;
  const onExitFileEditorForAgentHandoff = props.onExitFileEditorForAgentHandoff;
  const onSave = props.onSave ?? sessionActions.onSaveActiveFileEditor;
  const onSelectTab = props.onSelectTab ?? sessionActions.onFocusFileEditorTab;
  const onCloseTab = props.onCloseTab ?? sessionActions.onCloseFileEditorTab;
  const onOpenFileEditor = props.onOpenFileEditor;
  const onOpenWorkspaceBrowser = props.onOpenWorkspaceBrowser ?? sessionActions.onOpenWorkspaceBrowser;
  const onSetActiveWorkspaceContentTab = props.onSetActiveWorkspaceContentTab ?? sessionActions.onSetActiveWorkspaceContentTab;

  if (!tabs.length || !activePath) {
    return null;
  }

  const activeTab = tabs.find((tab) => tab.path === activePath) ?? tabs[0];
  const pathName = activeTab?.path || "";
  const onChange = props.onChange ?? ((value: string) => sessionActions.onChangeFileEditorTabContent(pathName, value));
  const content = activeTab?.content || "";
  const savedContent = activeTab?.savedContent || "";
  const isLoading = activeTab?.isLoading ?? false;
  const isSaving = activeTab?.isSaving ?? false;
  const errorMessage = activeTab?.errorMessage ?? null;
  const isImage = activeTab?.kind === "image";
  const isExternal = activeTab?.kind === "external";
  const isTextTab = activeTab?.kind === "text";
  const imageDataUrl = activeTab?.imageDataUrl ?? null;
  const isReadOnlyTab = activeTab?.isReadOnly === true;
  const isDirty = isTextTab && !isReadOnlyTab && content !== savedContent;
  const language = useMemo(() => resolveMonacoLanguageId(pathName), [pathName]);
  const disposeSendActionsRef = useRef<(() => void) | null>(null);
  const [monacoEditor, setMonacoEditor] = useState<editor.IStandaloneCodeEditor | null>(null);
  const [markdownViewByTabPath, setMarkdownViewByTabPath] = useState<Record<string, MarkdownEditorTabView>>({});
  const isMarkdownFile = isTextTab && /\.(md|markdown)$/i.test(pathName);
  // CSV and TSV files open as a table; Text switches to the editor, including for read-only tabs.
  const delimiter = isTextTab && !isLoading ? delimiterForFile(pathName, content) : null;
  const [delimitedViewByTabPath, setDelimitedViewByTabPath] = useState<Record<string, DelimitedFileView>>({});
  const delimitedView: DelimitedFileView = delimiter === null ? "text" : delimitedViewByTabPath[pathName] ?? "table";
  const supportsWorkspaceFileLinkDrop =
    isTextTab &&
    !isReadOnlyTab &&
    (isWorkspaceNoteMarkdownPath(pathName) || isWorkspaceSpecMarkdownPath(pathName));
  const monacoRef = useRef<Monaco | null>(null);
  const editorRootPath = activeTab?.rootPath ?? sessionData.project?.rootPath ?? null;
  const projectRootPath = sessionData.project?.rootPath ?? null;
  const monacoModelPath = useMemo(() => buildMonacoModelPath(pathName, editorRootPath), [pathName, editorRootPath]);
  const monacoTheme = useMemo(
    () => resolveFileEditorMonacoTheme(fileEditorThemeId, resolvedTheme),
    [fileEditorThemeId, resolvedTheme]
  );
  const editorOptions = useMemo(() => codeEditorOptions(isReadOnlyTab), [isReadOnlyTab]);

  const defaultMarkdownView = resolveDefaultMarkdownView(pathName, props.defaultMarkdownView);
  const markdownView = useMemo<MarkdownEditorTabView>(() => {
    if (!isMarkdownFile || isReadOnlyTab) {
      return "edit";
    }
    return markdownViewByTabPath[pathName] ?? defaultMarkdownView;
  }, [defaultMarkdownView, isMarkdownFile, isReadOnlyTab, markdownViewByTabPath, pathName]);

  const previewContent = useMemo(
    () => (isMarkdownFile ? resolveMarkdownPreviewContent(pathName, content) : content),
    [content, isMarkdownFile, pathName]
  );

  const setMarkdownView = useCallback(
    (mode: MarkdownEditorTabView) => {
      if (!isMarkdownFile || isReadOnlyTab) {
        return;
      }
      setMarkdownViewByTabPath((prev) => ({ ...prev, [pathName]: mode }));
    },
    [isMarkdownFile, isReadOnlyTab, pathName]
  );

  useEffect(() => {
    const openPaths = new Set(tabs.map((tab) => tab.path));
    setDelimitedViewByTabPath((prev) => Object.keys(prev).every((path) => openPaths.has(path)) ? prev
      : Object.fromEntries(Object.entries(prev).filter(([path]) => openPaths.has(path))));
    setMarkdownViewByTabPath((prev) => {
      const staleKeys = Object.keys(prev).filter((path) => !openPaths.has(path));
      if (staleKeys.length === 0) {
        return prev;
      }
      const next = { ...prev };
      for (const path of staleKeys) {
        delete next[path];
      }
      return next;
    });
  }, [tabs]);

  useEffect(() => {
    if ((isMarkdownFile && markdownView === "preview") || delimitedView === "table") {
      setMonacoEditor(null);
    }
  }, [isMarkdownFile, markdownView, delimitedView]);

  const handleMarkdownLinkClick = async (href: string) => {
    const projectId = sessionData.project?.id ?? null;
    if (!projectId) {
      return;
    }

    const workspaceLinkTarget = resolveWorkspaceMarkdownLinkTarget(pathName, href);
    if (workspaceLinkTarget && onOpenFileEditor) {
      const rootPath = editorRootPath ?? sessionData.project?.rootPath ?? null;

      try {
        const linkTargetRequest = { projectId, path: workspaceLinkTarget, rootPath: rootPath || undefined };
        const linkTargetKind = resolveWorkspaceFileViewKind(workspaceLinkTarget);
        if (linkTargetKind === "image") {
          await noraWorkspaceClient.readWorkspaceImageFile(linkTargetRequest);
        } else if (linkTargetKind === "external") {
          const stat = await noraWorkspaceClient.statWorkspacePath(linkTargetRequest);
          if (stat.kind !== "file") {
            throw new Error(`${workspaceLinkTarget} is not a workspace file.`);
          }
        } else {
          await noraWorkspaceClient.readWorkspaceFile(linkTargetRequest);
        }

        await onOpenFileEditor(workspaceLinkTarget, {
          selectChange: false,
          rootPath
        });
        return;
      } catch {
        // fall through to browser handling when the link does not resolve in the workspace
      }
    }

    const normalizedUrl = normalizeBrowserUrl(href);
    if (!normalizedUrl) {
      return;
    }

    onSetActiveWorkspaceContentTab(null);
    onOpenWorkspaceBrowser(projectId, normalizedUrl);
  };

  const sendTargetsKey = useMemo(
    () => (agentSendTargets ?? []).map((target) => `${target.id}\n${target.label}`).join("\0"),
    [agentSendTargets]
  );

  const registerAppMonacoTheme = useAppMonacoTheme(monacoTheme === APP_MONACO_THEME);
  const handleEditorBeforeMount: BeforeMount = (monacoInstance) => {
    monacoRef.current = monacoInstance;
    registerAppMonacoTheme(monacoInstance);
    configureMonacoTypeScript(monacoInstance, projectRootPath);
  };

  const handleEditorMount: OnMount = (editorInstance, monacoInstance) => {
    monacoRef.current = monacoInstance;
    setMonacoEditor(editorInstance);
  };

  useEffect(() => {
    if (!monacoRef.current) {
      return;
    }
    configureMonacoTypeScript(monacoRef.current, projectRootPath);
  }, [projectRootPath]);

  useFileEditorMonacoWorkspaceSupport({
    monaco: monacoRef.current,
    projectId: sessionData.project?.id ?? null,
    projectRootPath
  });

  useEffect(() => {
    if (!isTextTab) {
      setMonacoEditor(null);
    }
  }, [isTextTab]);

  useLayoutEffect(() => {
    disposeSendActionsRef.current?.();
    disposeSendActionsRef.current = null;

    if (!monacoEditor || !isTextTab) {
      return;
    }

    const targets = agentSendTargets ?? [];
    if (targets.length === 0) {
      return;
    }

    const disposables: Array<{ dispose: () => void }> = [];
    for (const target of targets) {
      disposables.push(
        monacoEditor.addAction({
          id: `nora.sendSelectionToAgent.${target.id}`,
          label: `Send selection to ${target.label}`,
          contextMenuGroupId: "navigation",
          contextMenuOrder: 1.85,
          run: (ed) => {
            const text = getMultiSelectionText(ed);
            if (!text) {
              return;
            }
            void (async () => {
              onExitFileEditorForAgentHandoff?.();
              await handoffThread(native.store, target.id, `${text}\n\nSource file: ${editorRootPath ? joinWorkspacePath(editorRootPath, pathName) : pathName}`);
            })();
          }
        })
      );
    }

    disposeSendActionsRef.current = () => {
      disposables.forEach((d) => d.dispose());
    };

    return () => {
      disposeSendActionsRef.current?.();
      disposeSendActionsRef.current = null;
    };
  }, [isTextTab, monacoEditor, onExitFileEditorForAgentHandoff, sendTargetsKey]);

  // Another computer's editor may be on screen in front of this one.
  const paneVisible = usePaneVisible();
  const saveFromShortcut = useCallback(() => {
    if (paneVisible && !isLoading && !isSaving && isTextTab && !isReadOnlyTab) {
      onSave();
    }
  }, [paneVisible, isTextTab, isLoading, isReadOnlyTab, isSaving, onSave]);
  useWindowKeybinding("save-document", saveFromShortcut);

  const monacoFileEditor = (
    <CodeEditor
      projectId={activeTab?.projectId ?? ""}
      path={pathName}
      modelPath={monacoModelPath}
      language={language}
      theme={monacoTheme}
      content={content}
      options={editorOptions}
      beforeMount={handleEditorBeforeMount}
      onMount={handleEditorMount}
      onChange={onChange}
    />
  );

  const handleEditorDragOverCapture = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    if (!supportsWorkspaceFileLinkDrop || !dataTransferDeclaresWorkspaceRelativePath(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, [supportsWorkspaceFileLinkDrop]);

  const handleEditorDropCapture = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    if (!supportsWorkspaceFileLinkDrop || !monacoEditor) {
      return;
    }

    const droppedPath = readWorkspaceRelativePathFromDataTransfer(event.dataTransfer);
    if (!droppedPath) {
      return;
    }

    const markdownLink = buildWorkspaceMarkdownLink(pathName, droppedPath);
    const model = monacoEditor.getModel();
    if (!markdownLink || !model) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const dropPosition = monacoEditor.getTargetAtClientPoint(event.clientX, event.clientY)?.position ?? null;
    const targetRange = dropPosition
      ? {
          startLineNumber: dropPosition.lineNumber,
          startColumn: dropPosition.column,
          endLineNumber: dropPosition.lineNumber,
          endColumn: dropPosition.column
        }
      : monacoEditor.getSelection();
    if (!targetRange) {
      return;
    }

    const insertedTextStartOffset = model.getOffsetAt({
      lineNumber: targetRange.startLineNumber,
      column: targetRange.startColumn
    });
    monacoEditor.executeEdits("nora.workspace-file-link-drop", [
      {
        range: targetRange,
        text: markdownLink,
        forceMoveMarkers: true
      }
    ]);
    monacoEditor.focus();
    monacoEditor.setPosition(model.getPositionAt(insertedTextStartOffset + markdownLink.length));
  }, [monacoEditor, pathName, supportsWorkspaceFileLinkDrop]);

  return (
    <div className="center-column-surface flex h-full min-h-0 flex-col bg-card">
      {showTabStrip ? (
      <div className="border-b border-border/50 bg-transparent px-2 pt-2">
        <div className="thin-scrollbar flex items-end gap-1 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const tabDirty = tab.kind === "text" && tab.isReadOnly !== true && tab.content !== tab.savedContent;
            const isActive = tab.path === activePath;
            const label = getFileEditorLeafName(tab.path);
            return (
              <div
                key={tab.path}
                className={cn(
                  "group flex min-w-0 max-w-[240px] items-center gap-1 rounded-t-[6px] border border-b-0 px-3 py-2 text-sm transition",
                  isActive
                    ? "border-border bg-background text-foreground"
                    : "border-transparent bg-muted/40 text-muted-foreground hover:bg-muted/60"
                )}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left"
                  onClick={() => onSelectTab(tab.path)}
                  title={tab.path}
                >
                  <span className="truncate">{label}</span>
                  {tabDirty ? <span className="ml-1 text-primary">•</span> : null}
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  onClick={() => onCloseTab(tab.path)}
                  aria-label={`Close ${tab.path}`}
                  title={`Close ${tab.path}`}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      ) : null}
      {errorMessage ? (
        <div className="m-4 flex items-start gap-3 rounded-lg border border-destructive/35 bg-destructive/8 px-4 py-3 text-sm text-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0">
            <div className="font-medium">Editor error</div>
            <div className="mt-1 text-muted-foreground">{errorMessage}</div>
          </div>
        </div>
      ) : null}
      <div className="file-viewer relative min-h-0 flex-1">
        <FileEditorFloatingToolbar pathName={pathName} isDirty={isDirty}
          clearance={!isLoading && delimiter !== null && delimitedView === "table" ? "sticky-header" : "content"}>
          {!isLoading && isMarkdownFile && !isReadOnlyTab ? (
            <FileEditorViewToggle label="Markdown view" value={markdownView} options={MARKDOWN_VIEWS} onChange={setMarkdownView} />
          ) : delimiter !== null ? (
            <FileEditorViewToggle label="Table view" value={delimitedView} options={DELIMITED_VIEWS}
              onChange={(view) => setDelimitedViewByTabPath((current) => ({ ...current, [pathName]: view }))} />
          ) : null}
        </FileEditorFloatingToolbar>
        <div className="h-full min-h-0 overflow-hidden bg-card">
          {isLoading ? (
            <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading file contents...
            </div>
          ) : isExternal && activeTab ? (
            <ExternalFilePlaceholder tab={activeTab} />
          ) : isImage ? (
            imageDataUrl ? (
              <div className="flex h-full items-center justify-center bg-muted/20 p-6">
                <img
                  src={imageDataUrl}
                  alt={pathName}
                  className="max-h-full max-w-full rounded-lg object-contain shadow-lg"
                />
              </div>
            ) : (
              <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
                <ImageIcon className="size-4" />
                Unable to preview this image.
              </div>
            )
            ) : delimiter !== null && delimitedView === "table" ? (
            <DelimitedTableView content={content} delimiter={delimiter} />
          ) : isMarkdownFile && (isReadOnlyTab || markdownView === "preview") ? (
            <div className="thin-scrollbar h-full min-h-0 overflow-auto px-4 pb-4 pt-16">
              <MarkdownRenderer onLinkClick={handleMarkdownLinkClick}>{previewContent}</MarkdownRenderer>
            </div>
          ) : isMarkdownFile && markdownView === "hybrid" ? (
            <div className="flex h-full min-h-0 flex-row">
              <div
                className="min-h-0 min-w-0 flex-1 border-r border-border/50"
                onDragOverCapture={handleEditorDragOverCapture}
                onDropCapture={handleEditorDropCapture}
              >
                {monacoFileEditor}
              </div>
              <div className="thin-scrollbar min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-4 pt-16">
                <MarkdownRenderer onLinkClick={handleMarkdownLinkClick}>{previewContent}</MarkdownRenderer>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-0" onDragOverCapture={handleEditorDragOverCapture} onDropCapture={handleEditorDropCapture}>
              {monacoFileEditor}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
