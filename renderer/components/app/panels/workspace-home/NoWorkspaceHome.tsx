import { useMemo, useState } from "react";
import { ArrowRight, FolderPlus, Pin, Search } from "lucide-react";
import { RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS } from "@shared/keybindings/commandIds";
import { KeybindingKeys } from "@/components/app/shared/KeybindingKeys";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { WorkspaceAvatar } from "@/components/app/shared/WorkspaceAvatar";
import { SidebarUserAvatar } from "@/components/app/sidebar/SidebarUserAvatar";
import { GlobalActivity } from "./GlobalActivity";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { NoWorkspaceHomeProps } from "@/components/app/types/workspace-home/home.types";

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

export function NoWorkspaceHome({
  workspaces,
  recentWorkspaces,
  onOpenWorkspace,
  onOpenRecent,
  onAddWorkspace,
  onConnect,
  calendarWorkspaceId
}: NoWorkspaceHomeProps) {
  const [query, setQuery] = useState("");
  const now = useThreadTime();
  const entries = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return [...workspaces, ...recentWorkspaces].filter((entry) =>
      !needle || `${entry.name} ${entry.rootPath}`.toLocaleLowerCase().includes(needle));
  }, [workspaces, recentWorkspaces, query]);
  const hasAny = workspaces.length + recentWorkspaces.length > 0;

  return (
    <section aria-label="Home" className="workspace-home min-h-0 flex-1 overflow-y-auto [container-type:inline-size]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-[clamp(1rem,3cqi,2.5rem)]">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <NoraGlyph className="size-8 shrink-0" />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Home</h1>
              <p className="text-xs text-muted-foreground">{dateFormat.format(now)}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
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
            <SidebarUserAvatar side="bottom" align="end" />
          </div>
        </header>
        <GlobalActivity onConnect={onConnect} calendarWorkspaceId={calendarWorkspaceId}>
          <section aria-labelledby="workspace-picker-list" className="rounded-xl border bg-card p-4">
            <h2 id="workspace-picker-list" className="mb-3 flex items-center justify-between text-sm font-semibold">
              Workspaces <span className="text-xs font-medium tabular-nums text-muted-foreground">{entries.length}</span>
            </h2>
            {hasAny && <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-2 size-4 text-muted-foreground" aria-hidden="true" />
              <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a workspace…" aria-label="Find a workspace" className="h-8 pl-9" />
            </div>}
            <div className="-mx-2 max-h-72 overflow-y-auto">
              {entries.map((entry) => {
                const recent = entry.recentIndex !== undefined;
                const shortcut = entry.recentIndex === undefined ? undefined : RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS[entry.recentIndex];
                return <button key={entry.id} type="button" title={entry.rootPath}
                  onClick={() => recent ? onOpenRecent(entry.rootPath) : onOpenWorkspace(entry.id)}
                  className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <WorkspaceAvatar workspace={entry} logoStyle="plain" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{entry.name}</span>
                      {entry.pinned && <Pin className="size-3 shrink-0 text-muted-foreground" aria-label="Pinned" />}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{recent && "Recent · "}{entry.rootPath}</span>
                  </span>
                  {shortcut ? <KeybindingKeys commandId={shortcut} /> :
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />}
                </button>;
              })}
            </div>
            {!entries.length && <p role="status" className="py-4 text-center text-sm text-muted-foreground">
              {hasAny ? "No matching workspaces." : "Add a workspace to get started."}
            </p>}
          </section>
        </GlobalActivity>
      </div>
    </section>
  );
}
