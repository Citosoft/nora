import { SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import { StatusBarContext } from "@/components/app/logic/statusBarContext";
import type { AppBootstrapShellProps } from "@/components/app/types/appBootstrapShell.types";

export function AppBootstrapShell({
  statusBar,
  titleBar,
  topBanners,
  mainContent,
  activity,
  appTools
}: AppBootstrapShellProps) {
  return (
    <StatusBarContext.Provider value={statusBar}>
      <div className="flex h-screen flex-col overflow-hidden">
        {titleBar}
        {topBanners}
        {activity}
        <div className="flex min-h-0 flex-1 overflow-hidden border-t border-border/60">
          <aside aria-label="App utilities" style={{ width: SIDEBAR_MODE_STRIP_WIDTH }} className="flex shrink-0 flex-col items-center justify-end border-r border-border/50 py-3">{appTools}</aside>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{mainContent}</div>
        </div>
      </div>
    </StatusBarContext.Provider>
  );
}
