import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, FileText, Pin, Trash2 } from "lucide-react";
import { obsidianClient } from "@/components/app/clients/obsidianClient";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useObsidianDocuments } from "@/components/app/hooks/useObsidianDocuments";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { filterWorkspaceDocuments } from "@/components/app/logic/workspace-navigation/documents";
import type { DocumentsSidebarProps } from "@/components/app/types/documentsSidebar.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Documents mode in the main workspace sidebar: Notes, Specs, and (when enabled) Obsidian switcher and filtered list. */
export function DocumentsSidebar({ projectId, query, collapsed }: DocumentsSidebarProps) {
  const { noteCenterProps: notes, specCenterProps: specs } = useAppMainCenterContent();
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);
  const [error, setError] = useState<string | null>(null);
  const [showFullVault, setShowFullVault] = useState(false);

  const obsidian = useObsidianDocuments(projectId, { fullVault: showFullVault });

  useEffect(() => {
    setShowFullVault(false);
  }, [projectId]);

  // If Obsidian gets disabled while viewing the Obsidian tab, fall back cleanly to Notes.
  useEffect(() => {
    if (view.documentKind === "obsidian" && !obsidian.enabled) {
      updateView({ documentKind: "notes", documentPath: null });
    }
  }, [obsidian.enabled, updateView, view.documentKind]);

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const isNotes = view.documentKind === "notes";
  const isObsidian = view.documentKind === "obsidian" && obsidian.enabled;
  const noteState = notes.workspaceNotes[projectId];
  const specState = specs.workspaceSpecs[projectId];
  const state = isNotes ? noteState : specState;
  const noteCount = noteState?.notes.length ?? 0;
  const specCount = specState?.specs.length ?? 0;
  const obsidianCount = obsidian.notes.length;
  const entries = isNotes ? (noteState?.notes ?? []) : (specState?.specs ?? []);
  const visible = filterWorkspaceDocuments(entries, query);
  const visibleObsidian = filterWorkspaceDocuments(obsidian.notes, query);
  const open = isNotes ? notes.onOpenNote : specs.onOpenSpec;
  const remove = isNotes ? notes.onDeleteNote : specs.onDeleteSpec;
  const pinnedSet = new Set(obsidian.target?.pinnedNotes ?? []);

  return (
    <section aria-label="Workspace documents" className="flex min-h-0 w-full flex-1 flex-col">
      <Tabs
        value={isObsidian ? "obsidian" : view.documentKind === "specs" ? "specs" : "notes"}
        onValueChange={(value) => {
          if (value === "notes" || value === "specs" || (value === "obsidian" && obsidian.enabled)) {
            setError(null);
            updateView({ documentKind: value });
          }
        }}
        className="shrink-0 px-3 pb-2"
      >
        <TabsList className="w-full">
          <TabsTrigger value="notes" className="flex-1 justify-center">
            Notes
            {noteCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{noteCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="specs" className="flex-1 justify-center">
            Specs
            {specCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{specCount}</span>}
          </TabsTrigger>
          {obsidian.enabled ? (
            <TabsTrigger value="obsidian" className="flex-1 justify-center">
              Obsidian
              {obsidianCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{obsidianCount}</span>}
            </TabsTrigger>
          ) : null}
        </TabsList>
      </Tabs>

      {isObsidian && obsidian.target ? (
        <div className="flex items-center justify-between gap-2 px-3 pb-2 text-[11px] text-muted-foreground">
          <span className="min-w-0 truncate" title={obsidian.target.folder ?? obsidian.target.vaultName}>
            {showFullVault || !obsidian.target.folder ? obsidian.target.vaultName : obsidian.target.folder}
          </span>
          {obsidian.target.folder ? (
            <button
              type="button"
              className="shrink-0 text-[11px] text-primary hover:underline"
              onClick={() => setShowFullVault((current) => !current)}
            >
              {showFullVault ? "Project folder" : "Full vault"}
            </button>
          ) : null}
        </div>
      ) : null}

      {(error || (isObsidian ? obsidian.errorMessage : state?.errorMessage)) && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {error ?? (isObsidian ? obsidian.errorMessage : state?.errorMessage)}
        </p>
      )}

      {isObsidian ? (
        <nav aria-label="Obsidian notes" className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {visibleObsidian.length > 0 ? (
            <ul className="space-y-0.5">
              {visibleObsidian.map((entry) => {
                const active = view.documentPath === entry.path;
                const isPinned = pinnedSet.has(entry.path);
                return (
                  <li
                    key={entry.path}
                    className={`group flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
                  >
                    <button
                      type="button"
                      className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-current={active ? "page" : undefined}
                      title={entry.path}
                      onClick={() => {
                        setError(null);
                        updateView({ documentKind: "obsidian", documentPath: entry.path });
                        openTool(projectId, "documents");
                      }}
                    >
                      <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`size-6 shrink-0 ${isPinned ? "text-primary opacity-100" : "text-muted-foreground opacity-0 focus-visible:opacity-100 group-hover:opacity-100"}`}
                      aria-label={isPinned ? `Unpin ${entry.title}` : `Pin ${entry.title} to thread context`}
                      onClick={() => obsidian.togglePinNote(entry.path)}
                    >
                      <Pin className="size-3.5" aria-hidden="true" />
                    </Button>
                    {obsidian.target ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                        aria-label={`Open ${entry.title} in Obsidian`}
                        onClick={() => {
                          if (obsidian.target) {
                            void obsidianClient()?.openNote(obsidian.target.vaultName, entry.path);
                          }
                        }}
                      >
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              {obsidian.isLoading
                ? "Loading Obsidian notes…"
                : query.trim()
                  ? "No matching Obsidian notes."
                  : "No Obsidian notes in this folder yet."}
            </p>
          )}
        </nav>
      ) : (
        <nav aria-label={isNotes ? "Notes" : "Specs"} className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {visible.length > 0 ? (
            <ul className="space-y-0.5">
              {visible.map((entry) => {
                const active = view.documentPath === entry.path;
                return (
                  <li
                    key={entry.path}
                    className={`group flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
                  >
                    <button
                      type="button"
                      className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-current={active ? "page" : undefined}
                      title={entry.path}
                      onClick={() => {
                        setError(null);
                        updateView({ documentPath: entry.path });
                        open(projectId, entry.path);
                        openTool(projectId, "documents");
                      }}
                    >
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`Delete ${entry.title}`}
                      onClick={() => {
                        setError(null);
                        void remove(projectId, entry.path).catch(() => setError("Document could not be deleted."));
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              {state?.isLoading ? "Loading documents…" : query.trim() ? "No matching documents." : `No ${view.documentKind} yet.`}
            </p>
          )}
        </nav>
      )}
    </section>
  );
}
