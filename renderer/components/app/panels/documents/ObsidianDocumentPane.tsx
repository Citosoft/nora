import { useCallback, useEffect, useState } from "react";
import { obsidianClient } from "@/components/app/clients/obsidianClient";
import { notifyObsidianNotesChanged, useObsidianDocuments } from "@/components/app/hooks/useObsidianDocuments";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { Button } from "@/components/ui/button";
import type { ObsidianNoteDetail } from "@shared/types/obsidian/obsidian.types";
import { BookOpen, ExternalLink, LoaderCircle, Pin, Plus, RotateCcw, Save } from "lucide-react";

interface ObsidianDocumentPaneProps {
  projectId: string;
  notePath: string | null;
  onSelectNote: (notePath: string) => void;
}

export function ObsidianDocumentPane({ projectId, notePath, onSelectNote }: ObsidianDocumentPaneProps) {
  const obsidian = useObsidianDocuments(projectId, { fullVault: true });
  const workspaceKey = obsidian.workspaceKey;
  const [note, setNote] = useState<ObsidianNoteDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNote = useCallback(async (targetPath: string) => {
    const client = obsidianClient();
    if (!client || !workspaceKey) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await client.readNote(workspaceKey, targetPath);
      setNote(detail);
      setDraft(detail.content);
    } catch (cause) {
      setNote(null);
      setError(readIpcErrorMessage(cause, "Could not open this Obsidian note."));
    } finally {
      setLoading(false);
    }
  }, [workspaceKey]);

  useEffect(() => {
    if (!notePath) {
      setNote(null);
      setDraft("");
      setError(null);
      return;
    }
    void loadNote(notePath);
  }, [notePath, loadNote]);

  const isDirty = note !== null && draft !== note.content;
  const isPinned = Boolean(note && obsidian.target?.pinnedNotes.includes(note.path));

  const handleSave = useCallback(async () => {
    const client = obsidianClient();
    if (!client || !note || !isDirty || saving || !workspaceKey) return;
    setSaving(true);
    setError(null);
    try {
      await client.writeNote(workspaceKey, note.path, draft);
      notifyObsidianNotesChanged(workspaceKey);
      const refreshed = await client.readNote(workspaceKey, note.path);
      setNote(refreshed);
      setDraft(refreshed.content);
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not save this Obsidian note."));
    } finally {
      setSaving(false);
    }
  }, [draft, isDirty, note, workspaceKey, saving]);

  const handleCreateNote = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const createdPath = await obsidian.createNote();
      if (createdPath) {
        onSelectNote(createdPath);
      }
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not create a new Obsidian note."));
    } finally {
      setCreating(false);
    }
  };

  const openWikilink = (targetName: string) => {
    const lower = targetName.toLowerCase();
    const match = obsidian.notes.find(
      (entry) =>
        entry.title.toLowerCase() === lower ||
        entry.path.toLowerCase() === lower ||
        entry.path.toLowerCase() === `${lower}.md`
    );
    if (match) {
      onSelectNote(match.path);
    }
  };

  if (!notePath) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <BookOpen className="size-8 text-muted-foreground/60" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">
            {obsidian.target ? `Obsidian · ${obsidian.target.vaultName}` : "Obsidian"}
          </p>
          <p className="text-xs text-muted-foreground">
            Select a note from the sidebar to read and edit it here, or create a new one.
          </p>
        </div>
        {obsidian.enabled ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={creating}
            onClick={() => { void handleCreateNote(); }}
          >
            {creating ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
            New Obsidian note
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <h2 className="truncate text-sm font-medium text-foreground">
              {note?.title ?? notePath.split("/").pop()?.replace(/\.md$/i, "") ?? notePath}
            </h2>
            {isDirty ? (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-500">
                Unsaved
              </span>
            ) : null}
          </div>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={note?.path ?? notePath}>
            {obsidian.target?.vaultName ? `${obsidian.target.vaultName} / ` : ""}
            {note?.path ?? notePath}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {note ? (
            <>
              <Button
                type="button"
                variant={isPinned ? "secondary" : "ghost"}
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => obsidian.togglePinNote(note.path)}
              >
                <Pin className={`size-3.5 ${isPinned ? "text-primary" : ""}`} aria-hidden="true" />
                {isPinned ? "Pinned" : "Pin"}
              </Button>
              {obsidian.target ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={() => {
                    if (obsidian.target) {
                      void obsidianClient()?.openNote(obsidian.target.vaultName, note.path);
                    }
                  }}
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Open in Obsidian
                </Button>
              ) : null}
              {isDirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  disabled={saving}
                  onClick={() => setDraft(note.content)}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Revert
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                className="h-7 gap-1 text-xs"
                disabled={!isDirty || saving}
                onClick={() => { void handleSave(); }}
              >
                {saving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Save className="size-3.5" aria-hidden="true" />}
                Save
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      {note && (note.tags.length > 0 || note.wikilinks.length > 0) ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border/50 bg-muted/20 px-4 py-1.5 text-[11px]">
          {note.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">
              #{tag}
            </span>
          ))}
          {note.wikilinks.map((link) => (
            <button
              key={link}
              type="button"
              className="rounded-full border border-border/60 bg-background px-2 py-0.5 text-primary hover:bg-accent"
              onClick={() => openWikilink(link)}
            >
              [[{link}]]
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Loading note…
        </div>
      ) : note ? (
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
              event.preventDefault();
              void handleSave();
            }
          }}
          aria-label={`Edit ${note.title}`}
          spellCheck
          className="min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-foreground focus:outline-none"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
          Unable to load this note.
        </div>
      )}
    </div>
  );
}
