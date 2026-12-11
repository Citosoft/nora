import { useMemo, useState } from "react";
import { ArrowRight, FolderPlus, Pin, Search } from "lucide-react";
import { RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS } from "@shared/keybindings/commandIds";
import { KeybindingKeys } from "@/components/app/shared/KeybindingKeys";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { WorkspaceAvatar } from "@/components/app/shared/WorkspaceAvatar";
import { WorkspaceHomeHeading } from "./WorkspaceHomeHeading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { NoWorkspaceHomeProps } from "@/components/app/types/workspace-home/home.types";

/** Center workspace picker shown when no workspace is open. */
export function NoWorkspaceHome({
  workspaces,
  recentWorkspaces,
  onOpenWorkspace,
  onOpenRecent,
  onAddWorkspace
}: NoWorkspaceHomeProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const filteredWorkspaces = useMemo(
    () => (needle ? workspaces.filter((entry) => `${entry.name} ${entry.rootPath}`.toLocaleLowerCase().includes(needle)) : workspaces),
    [needle, workspaces]
  );
  const filteredRecent = useMemo(
    () => (needle ? recentWorkspaces.filter((entry) => `${entry.name} ${entry.rootPath}`.toLocaleLowerCase().includes(needle)) : recentWorkspaces),
    [needle, recentWorkspaces]
  );
  const hasAny = workspaces.length > 0 || recentWorkspaces.length > 0;
  const hasMatches = filteredWorkspaces.length > 0 || filteredRecent.length > 0;

  return (
    <section aria-label="Choose a workspace" className="workspace-home flex min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto my-auto flex w-full max-w-xl flex-col gap-5 px-6 py-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <NoraGlyph className="size-6 shrink-0" />
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">Choose a workspace</h1>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-2"
            tooltip={<KeybindingTooltip label="Add workspace" commandId="open-add-workspace" />}
            onClick={onAddWorkspace}
          >
            <FolderPlus className="size-4" aria-hidden="true" />
            <span>Add workspace</span>
            <KeybindingKeys commandId="open-add-workspace" />
          </Button>
        </div>

        {hasAny && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a workspace…"
              aria-label="Find a workspace"
              className="h-9 pl-9"
            />
          </div>
        )}

        {filteredWorkspaces.length > 0 && (
          <section aria-labelledby="workspace-picker-list" className="space-y-2">
            <WorkspaceHomeHeading id="workspace-picker-list" count={filteredWorkspaces.length}>
              Workspaces
            </WorkspaceHomeHeading>
            <div className="space-y-1">
              {filteredWorkspaces.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  onClick={() => onOpenWorkspace(workspace.id)}
                  className="group flex w-full min-w-0 items-center gap-3 rounded-lg border border-border/60 bg-card/50 px-3 py-2.5 text-left transition hover:border-border hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <WorkspaceAvatar workspace={{ id: workspace.id, name: workspace.name }} logoStyle="plain" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{workspace.name}</span>
                      {workspace.pinned && <Pin className="size-3 shrink-0 text-muted-foreground" aria-label="Pinned" />}
                    </span>
                    <span className="block truncate font-mono text-[11px] text-muted-foreground" title={workspace.rootPath}>
                      {workspace.rootPath}
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}

        {filteredRecent.length > 0 && (
          <section aria-labelledby="workspace-picker-recent" className="space-y-2">
            <WorkspaceHomeHeading id="workspace-picker-recent" count={filteredRecent.length}>
              Recent workspaces
            </WorkspaceHomeHeading>
            <div className="space-y-1">
              {filteredRecent.map((project, index) => (
                <button
                  key={project.rootPath}
                  type="button"
                  onClick={() => onOpenRecent(project.rootPath)}
                  className="group flex w-full min-w-0 items-center gap-3 rounded-lg border border-border/60 bg-card/40 px-3 py-2.5 text-left transition hover:border-border hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <WorkspaceAvatar workspace={{ id: project.rootPath, name: project.name }} logoStyle="plain" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{project.name}</span>
                    <span className="block truncate font-mono text-[11px] text-muted-foreground" title={project.rootPath}>
                      {project.rootPath}
                    </span>
                  </span>
                  {RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS[index] ? (
                    <KeybindingKeys commandId={RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS[index]} />
                  ) : (
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {!hasAny && (
          <div role="status" className="rounded-lg border border-dashed px-6 py-8 text-center text-sm text-muted-foreground">
            No workspaces yet. Add a folder to get started.
          </div>
        )}

        {hasAny && !hasMatches && (
          <div role="status" className="rounded-lg border border-dashed px-6 py-6 text-center text-sm text-muted-foreground">
            No matching workspaces.
          </div>
        )}
      </div>
    </section>
  );
}
