import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useWindowKeybinding } from "@/components/app/hooks/useKeybindings";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useActiveTaskThreads } from "@/components/app/hooks/useActiveTaskThreads";
import { taskThreadKey } from "@/components/app/logic/taskThreads";
import { TaskDueDateField } from "@/components/app/tasks/TaskDueDateField";
import { TaskSourceBadge } from "@/components/app/tasks/TaskSourceBadge";
import { TaskThreadIndicator } from "@/components/app/tasks/TaskThreadIndicator";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppMonacoTheme } from "@/components/app/hooks/useAppMonacoTheme";
import { APP_MONACO_THEME } from "@/components/app/logic/appMonacoTheme";
import Editor from "@monaco-editor/react";
import { CheckCircle2, CopyPlus, Eye, FileText, LoaderCircle, PencilLine, RotateCcw, Save, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { parseTaskDocument, updateTaskDocument } from "@shared/tasks/taskSource";

export function TaskPanel() {
  const { taskPanelProps } = useAppMainCenterContent();
  if (!taskPanelProps) {
    throw new Error("TaskPanel must be rendered with taskPanelProps in AppMainCenterContent.");
  }
  const {
    projectId,
    projectName,
    title,
    path,
    completed,
    updatedAt,
    boardSectionTitle,
    onOpenThread,
    content,
    savedContent,
    isCreating,
    isLoading,
    isSaving,
    errorMessage,
    onChange,
    onSave,
    onRevert,
    onClose,
    onStartThread,
    onDuplicateToNew
  } = taskPanelProps;
  const activeThread = useActiveTaskThreads().get(taskThreadKey(projectId, path)) ?? null;
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const registerAppMonacoTheme = useAppMonacoTheme(true);
  const isDirty = content !== savedContent;
  const isBusy = isCreating || isLoading || isSaving;
  // The preview shows the body only; the source frontmatter is rendered as a badge in the header instead.
  const taskDocument = useMemo(() => parseTaskDocument(content), [content]);
  const [dueDateError, setDueDateError] = useState<string | null>(null);
  // Edits the frontmatter in the editor buffer, so the change shows as unsaved and is saved like any other edit.
  const changeDueDate = (dueDate: string | null): void => {
    try {
      onChange(updateTaskDocument(content, { dueDate }));
      setDueDateError(null);
    } catch (error: unknown) {
      setDueDateError(error instanceof Error ? error.message : "The due date could not be set.");
    }
  };

  useEffect(() => {
    setMode(completed ? "preview" : "edit");
  }, [completed, path]);

  const saveFromShortcut = useCallback(() => {
    if (!isBusy) {
      onSave();
    }
  }, [isBusy, onSave]);
  useWindowKeybinding("save-document", saveFromShortcut);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="border-b border-border/50 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <FileText className="size-3.5" />
              {completed ? "Completed task" : "Project task"}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="truncate text-sm font-medium" title={title}>
                {title}
              </div>
              <Badge
                variant="outline"
                className={completed ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600" : ""}
              >
                {completed ? "Completed" : "Open"}
              </Badge>
            </div>
            <div className="mt-1 truncate text-[10px] text-muted-foreground" title={path}>
              {path}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{projectName}</Badge>
              {boardSectionTitle ? <Badge variant="outline">{boardSectionTitle}</Badge> : null}
              {taskDocument.source ? <TaskSourceBadge source={taskDocument.source} variant="link" /> : null}
              <TaskDueDateField dueDate={taskDocument.dueDate} disabled={isBusy} onChange={changeDueDate} />
              {dueDateError ? <span role="alert" className="text-[11px] text-destructive">{dueDateError}</span> : null}
              {updatedAt ? (
                <span className="text-[10px] text-muted-foreground">
                  Updated {new Date(updatedAt).toLocaleString()}
                </span>
              ) : null}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground">
              {isCreating ? "Creating task..." : isLoading ? "Loading task..." : isSaving ? "Saving task..." : isDirty ? "Unsaved changes" : "Saved"}
            </div>
            {activeThread ? (
              <div className="mt-3 flex items-center">
                <TaskThreadIndicator thread={activeThread} onOpenThread={onOpenThread} variant="labelled" />
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {completed ? null : (
              <>
                <Button variant="outline" size="sm" onClick={onRevert} disabled={isBusy || !isDirty}>
                  <RotateCcw className="size-3.5" />
                  Revert
                </Button>
                <Button variant="default" size="sm" tooltip={<KeybindingTooltip label="Save" commandId="save-document" />} onClick={onSave} disabled={isBusy || !isDirty}>
                  {isCreating || isSaving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                  Save
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={onClose}>
              <X className="size-3.5" />
              Back
            </Button>
          </div>
        </div>
      </div>

      <div className="border-b border-border/50 bg-background px-4 py-3">
        {completed ? (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-4 py-3 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <div className="font-medium text-foreground">This task is completed.</div>
              <div className="mt-1 text-muted-foreground">
                Completed tasks are read-only. Duplicate this task to create a new open task for follow-up work.
              </div>
              <div className="mt-3">
                <Button variant="outline" size="sm" onClick={onDuplicateToNew} disabled={isBusy}>
                  <CopyPlus className="size-3.5" />
                  Duplicate to new
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={onStartThread} disabled={isBusy}>
              <Sparkles className="size-3.5" />Start thread
            </Button>
            <span className="text-xs text-muted-foreground">Work on this task in a new thread.</span>
          </div>
        )}
      </div>

      {errorMessage ? (
        <div className="mx-4 mt-4 rounded-lg border border-destructive/35 bg-destructive/8 px-4 py-3 text-sm text-foreground">
          {errorMessage}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 px-4 pb-4 pt-3">
        <Tabs value={mode} onValueChange={(value) => setMode(value === "edit" ? "edit" : "preview")} className="flex h-full min-h-0 flex-col">
          <div className="mb-3">
            <TabsList>
              <TabsTrigger value="preview" className="inline-flex min-w-fit items-center gap-1.5 whitespace-nowrap">
                <Eye className="size-3.5" />
                Preview
              </TabsTrigger>
              <TabsTrigger
                value="edit"
                disabled={completed}
                className="inline-flex min-w-fit items-center gap-1.5 whitespace-nowrap"
              >
                <PencilLine className="size-3.5" />
                Edit
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="preview" className="min-h-0 flex-1">
            <div className="h-full min-h-0 overflow-auto rounded-lg border border-border/60 bg-background px-6 py-5">
              {isLoading ? (
                <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" />
                  Loading task contents...
                </div>
              ) : (
                <div className="space-y-3">
                  {isCreating ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-xs text-muted-foreground">
                      <LoaderCircle className="size-3.5 animate-spin text-primary" />
                      Creating task file...
                    </div>
                  ) : null}
                  <div className="space-y-4">
                    <MarkdownRenderer>
                      {taskDocument.body}
                    </MarkdownRenderer>
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value="edit" className="min-h-0 flex-1">
            <div className="h-full min-h-0 overflow-hidden rounded-lg border border-border/60 bg-background">
              {isLoading ? (
                <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" />
                  Loading task editor...
                </div>
              ) : (
                <Editor
                  path={path}
                  language="markdown"
                  value={content}
                  theme={APP_MONACO_THEME}
                  beforeMount={registerAppMonacoTheme}
                  onChange={(value) => onChange(value ?? "")}
                  options={{
                    automaticLayout: true,
                    minimap: { enabled: false },
                    fontSize: 12,
                    scrollBeyondLastLine: false,
                    wordWrap: "on",
                    smoothScrolling: true,
                    cursorBlinking: "smooth",
                    readOnly: completed || isCreating,
                    padding: { top: 16, bottom: 16 },
                    renderLineHighlight: "gutter",
                    tabSize: 2
                  }}
                  loading={
                    <div className="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
                      <LoaderCircle className="size-4 animate-spin" />
                      Loading editor...
                    </div>
                  }
                />
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
