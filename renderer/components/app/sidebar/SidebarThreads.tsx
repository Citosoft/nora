import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { ThreadNavigation } from "@/components/app/panels/threads/ThreadNavigation";
import { RemoteThreadScope } from "@/components/app/panels/remote-runtimes/RemoteThreadScope";
import type { SidebarThreadsProps } from "@/components/app/types/sidebarNavigation.types";
import { SidebarSharedThreads } from "./SidebarSharedThreads";

/** The workspace's thread list, on whichever computer it is; the sort, filter and grouping choices are the same for all of them. */
export function SidebarThreads({ remote, ...list }: SidebarThreadsProps) {
  const { preferences, setPreferences } = useWorkspaceNavigation();
  const threads = <ThreadNavigation {...list} unified
    sort={preferences.threadSort} onSortChange={(threadSort) => setPreferences((current) => ({ ...current, threadSort }))}
    sourceFilter={preferences.threadSourceFilter} onSourceFilterChange={(threadSourceFilter) => setPreferences((current) => ({ ...current, threadSourceFilter }))}
    grouping={preferences.threadGrouping} onGroupingChange={(threadGrouping) => setPreferences((current) => ({ ...current, threadGrouping }))} />;
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
    {remote?.content ? <RemoteThreadScope key={remote.runtime.runtimeId} host={remote} content={remote.content}>{threads}</RemoteThreadScope>
      : <>{threads}<SidebarSharedThreads collapsed={list.collapsed} /></>}
  </div>;
}
