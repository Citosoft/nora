import { useCallback, useState } from "react";
import { FileText, FolderGit2, RefreshCcw } from "lucide-react";
import { useRefreshWhileShown } from "@/components/app/hooks/useRefreshWhileShown";
import { useRemoteBench } from "@/components/app/hooks/useRemoteBench";
import { splitDisplayPath } from "@/components/app/logic/fileEditorPath";
import { SidebarIconAction } from "@/components/app/panels/changes-panel/SidebarIconAction";
import { SidebarTabBar } from "@/components/app/panels/changes-panel/SidebarTabBar";
import type { SidebarTabItem } from "@/components/app/types/changesPanelSections.types";
import type { RemoteBenchProps, RemoteChangesColumnProps } from "@/components/app/types/remoteWorkbench.types";
import { cn } from "@/lib/utils";
import { RemoteFileTree } from "./RemoteFileTree";
import { RemoteGitPanel } from "./RemoteGitPanel";

const TABS: readonly SidebarTabItem<"git" | "files">[] = [{ id: "git", label: "Git", Icon: FolderGit2 }, { id: "files", label: "Files", Icon: FileText }];

/** The changes column while another computer's workspace is on screen. */
export function RemoteChangesColumn({ host, collapsed }: RemoteChangesColumnProps) {
  const remote = useRemoteBench(host);
  const [tab, setTab] = useState<"git" | "files">("git");
  return <section aria-label={`Changes on ${host.runtime.name}`} className="workspace-shell-surface flex h-full min-h-0 min-w-0 flex-col overflow-hidden border-t border-border/70 bg-card">
    {!collapsed && remote && <>
      <div className="shrink-0"><SidebarTabBar<"git" | "files"> ariaLabel="Sidebar sections" iconOnlyInactive items={TABS} active={tab} onChange={setTab} /></div>
      {tab === "git" ? <RemoteChanges key={remote.workspaceId} remote={remote} /> : <RemoteFileTree remote={remote} />}
    </>}
  </section>;
}

function RemoteChanges({ remote }: RemoteBenchProps) {
  const { workspaceId, workbench, bench: { changes, checkoutPath }, online } = remote;
  const refresh = useCallback(() => { void workbench.refreshChanges(workspaceId); }, [workbench, workspaceId]);
  useRefreshWhileShown(online ? refresh : null);
  const { value, loading, error } = changes;
  return <>
    <div className="flex shrink-0 items-center gap-2 px-4 pt-3 text-xs">
      <span className="shrink-0 text-muted-foreground">Viewing</span>
      <span className="min-w-0 flex-1 truncate" title={checkoutPath ?? undefined}>{checkoutPath ? splitDisplayPath(checkoutPath).leaf : "Workspace folder"}</span>
      <SidebarIconAction label="Refresh git changes" icon={<RefreshCcw className={cn("size-3.5", loading && !value && "animate-spin")} aria-hidden="true" />} disabled={!online || loading} onClick={refresh} />
    </div>
    {error && online && <p role="alert" className="shrink-0 px-4 pt-2 text-xs text-destructive">{error}</p>}
    {value?.git ? <RemoteGitPanel key={checkoutPath} remote={remote} git={value.git} files={value.files} />
      : <p className="px-4 py-8 text-center text-xs text-muted-foreground">{value ? "This folder is not a Git repository." : error ? null : online ? "Reading changes…" : "This computer is not connected."}</p>}
  </>;
}
