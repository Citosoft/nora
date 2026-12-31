import { useCallback } from "react";
import { TerminalSquare, X } from "lucide-react";
import { useRefreshWhileShown } from "@/components/app/hooks/useRefreshWhileShown";
import { filterBySearchText } from "@/components/app/logic/workspace-navigation/toolSidebars";
import type { RemoteBenchProps, RemoteToolSidebarProps } from "@/components/app/types/remoteWorkbench.types";
import { Button } from "@/components/ui/button";
import { RemoteFileTree } from "./RemoteFileTree";

/** The main sidebar while a tool is open in another computer's workspace. */
export function RemoteToolSidebar({ remote, tool, query, collapsed }: RemoteToolSidebarProps) {
  if (collapsed) return <div className="min-h-0 flex-1" />;
  return tool === "files" ? <nav aria-label="Workspace files" className="flex min-h-0 w-full flex-1 flex-col overflow-hidden"><RemoteFileTree remote={remote} /></nav>
    : <RemoteTerminalList remote={remote} query={query} />;
}

function RemoteTerminalList({ remote: { workspaceId, workbench, bench, online }, query }: RemoteBenchProps & Pick<RemoteToolSidebarProps, "query">) {
  const refresh = useCallback(() => { void workbench.refreshTerminals(workspaceId); }, [workbench, workspaceId]);
  useRefreshWhileShown(online ? refresh : null);
  const terminals = filterBySearchText(bench.terminals.value ?? [], query, (terminal) => `${terminal.name} ${terminal.directory}`);
  return <nav aria-label="Workspace terminals" className="min-h-0 w-full flex-1 overflow-y-auto px-3 pb-2">
    <h3 className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
      <span className="min-w-0 flex-1 truncate">Open terminals</span><span className="text-[9px] tabular-nums">{terminals.length}</span>
    </h3>
    {bench.terminals.error && online && <p role="alert" className="px-2 py-1 text-xs text-destructive">{bench.terminals.error}</p>}
    <ul className="space-y-0.5">
      {terminals.map(({ id, name, directory, exitCode }) => {
        const active = bench.activeTerminalId === id;
        return <li key={id} className={`group relative flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}>
          <button type="button" aria-current={active ? "page" : undefined} title={directory} onClick={() => workbench.selectTerminal(workspaceId, id)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <TerminalSquare className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className={`size-1.5 shrink-0 rounded-full group-hover:opacity-0 group-focus-within:opacity-0 ${exitCode === null ? "bg-emerald-500" : "bg-muted-foreground/40"}`} aria-hidden="true" />
          </button>
          <Button variant="ghost" size="icon" className="absolute inset-y-0 right-1 my-auto size-6 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" aria-label={`Close ${name}`} tooltip="Close terminal"
            disabled={!online} onClick={() => { void workbench.closeTerminal(workspaceId, id); }}><X className="size-3.5" aria-hidden="true" /></Button>
        </li>;
      })}
    </ul>
    {bench.terminals.value && !terminals.length && <p className="px-2 py-1 text-xs text-muted-foreground">{query ? "No matching terminals." : "No terminals open."}</p>}
  </nav>;
}
