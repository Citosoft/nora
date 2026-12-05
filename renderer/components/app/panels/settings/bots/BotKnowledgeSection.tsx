import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { BookOpen, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { BOT_KNOWLEDGE_FILES_MAX } from "@shared/bots/home";
import { BOT_KNOWLEDGE_KIND_LABELS } from "@/components/app/constants/botKnowledgeLabels";
import { formatKnowledgeSize, readKnowledgeUpload } from "@/components/app/logic/botKnowledgeFiles";
import type { BotKnowledgeSectionProps } from "@/components/app/types/botHome.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Preview = { fileName: string; content: string | null };

/** Reference files in the bot's `knowledge/` folder that it can search and read on demand. */
export function BotKnowledgeSection({ home, disabled, compact = false }: BotKnowledgeSectionProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const files = home.snapshot?.knowledge ?? [];
  const locked = disabled || importing;
  const full = files.length >= BOT_KNOWLEDGE_FILES_MAX;

  const addFiles = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!picked.length) return;
    setImporting(true);
    const failures: string[] = [];
    for (const file of picked) {
      const read = await readKnowledgeUpload(file);
      // Import failures surface through `home.error` with the main process's reason (for example an unsupported type).
      if (!read.ok) failures.push(read.message);
      else await home.importKnowledge(read.upload);
    }
    setProblems(failures);
    setImporting(false);
  };

  const togglePreview = async (fileName: string): Promise<void> => {
    if (preview?.fileName === fileName) { setPreview(null); return; }
    setPreview({ fileName, content: null });
    const content = await home.readKnowledge(fileName);
    setPreview((current) => current?.fileName === fileName ? { fileName, content: content ?? "" } : current);
  };

  const remove = async (fileName: string): Promise<void> => {
    if (confirmDelete !== fileName) { setConfirmDelete(fileName); return; }
    setConfirmDelete(null);
    if (await home.deleteKnowledge(fileName) && preview?.fileName === fileName) setPreview(null);
  };

  return <div className="space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <span className="text-sm font-medium">Knowledge files</span>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Reference documents this bot can search and read when they are relevant, without loading them into every chat. Markdown, text, JSON, YAML, CSV, code and PDF (text only) are supported.
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 gap-1.5 px-2.5 text-xs" disabled={locked || full}
        onClick={() => picker.current?.click()}>
        <Plus className="size-3.5" aria-hidden="true" />{importing ? "Adding…" : "Add files…"}
      </Button>
      <input ref={picker} type="file" multiple hidden aria-label="Choose knowledge files" onChange={(event) => void addFiles(event)} />
    </div>

    {files.length ? (
      <ul className="divide-y rounded-md border" aria-label="Knowledge files">
        {files.map((file) => {
          const previewing = preview?.fileName === file.fileName;
          return <li key={file.fileName} className="space-y-2 px-3 py-2">
            <div className="flex items-center gap-2.5">
              <BookOpen className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium" title={file.fileName}>{file.fileName}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {BOT_KNOWLEDGE_KIND_LABELS[file.mimeKind]} · {formatKnowledgeSize(file.bytes)}
                  {file.mimeKind === "pdf" && ` · ${file.extractedChars.toLocaleString()} characters of text`}
                </span>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" disabled={disabled}
                aria-expanded={previewing} aria-label={`${previewing ? "Hide" : "Preview"} ${file.fileName}`} onClick={() => void togglePreview(file.fileName)}>
                {previewing ? <EyeOff className="size-3" aria-hidden="true" /> : <Eye className="size-3" aria-hidden="true" />}{previewing ? "Hide" : "Preview"}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={locked}
                className={cn("h-7 gap-1 px-2 text-xs", confirmDelete === file.fileName && "text-destructive hover:text-destructive")}
                aria-label={confirmDelete === file.fileName ? `Confirm deleting ${file.fileName}` : `Delete ${file.fileName}`}
                onClick={() => void remove(file.fileName)} onBlur={() => setConfirmDelete((current) => current === file.fileName ? null : current)}>
                <Trash2 className="size-3" aria-hidden="true" />{confirmDelete === file.fileName ? "Confirm" : "Delete"}
              </Button>
            </div>
            {previewing && <pre aria-label={`${file.fileName} contents`} aria-busy={preview.content === null}
              className={cn("overflow-auto whitespace-pre-wrap rounded-md border bg-muted/35 p-3 font-mono text-xs leading-relaxed", compact ? "max-h-48" : "max-h-72")}>
              {preview.content === null ? "Loading…" : preview.content || file.preview || "No readable text."}
            </pre>}
          </li>;
        })}
      </ul>
    ) : (
      <div className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
        No knowledge files yet. Add specs, runbooks, exports or reference docs for this bot to look things up in.
      </div>
    )}

    {full && <p role="status" className="text-xs text-muted-foreground">This bot has the maximum of {BOT_KNOWLEDGE_FILES_MAX} knowledge files. Delete one to add another.</p>}
    {problems.length > 0 && <ul role="alert" className="space-y-0.5 text-xs text-destructive">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
  </div>;
}
