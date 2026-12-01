import { useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { filterWorkspaceDocuments } from "@/components/app/logic/workspace-navigation/documents";
import type { DocumentsSidebarProps } from "@/components/app/types/documentsSidebar.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Documents mode in the main workspace sidebar: Notes and Specs switcher and filtered list for the active workspace. */
export function DocumentsSidebar({ projectId, query, collapsed }: DocumentsSidebarProps) {
  const { noteCenterProps: notes, specCenterProps: specs } = useAppMainCenterContent();
  const { view, updateView } = useWorkspaceView(projectId);
  const [error, setError] = useState<string | null>(null);

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const isNotes = view.documentKind === "notes";
  const noteState = notes.workspaceNotes[projectId];
  const specState = specs.workspaceSpecs[projectId];
  const state = isNotes ? noteState : specState;
  const noteCount = noteState?.notes.length ?? 0;
  const specCount = specState?.specs.length ?? 0;
  const entries = isNotes ? (noteState?.notes ?? []) : (specState?.specs ?? []);
  const visible = filterWorkspaceDocuments(entries, query);
  const open = isNotes ? notes.onOpenNote : specs.onOpenSpec;
  const remove = isNotes ? notes.onDeleteNote : specs.onDeleteSpec;

  return (
    <section aria-label="Workspace documents" className="flex min-h-0 w-full flex-1 flex-col">
      <Tabs
        value={view.documentKind}
        onValueChange={(value) => {
          if (value === "notes" || value === "specs") {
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
        </TabsList>
      </Tabs>
      {(error || state?.errorMessage) && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {error ?? state?.errorMessage}
        </p>
      )}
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
    </section>
  );
}
