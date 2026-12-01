import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useEffect, useMemo, useRef } from "react";
import { useWorkspaceSessionPanelActions, useWorkspaceSessionPanelData } from "@/components/app/context/workspaceSessionPanelContext";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { BrowserTabPanel } from "@/components/app/panels/BrowserTabPanel";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import type { WorkspaceSurfaceProps } from "@/components/app/types/workspaceToolSurfaces.types";
import { Button } from "@/components/ui/button";

export function WorkspaceBrowserTool({ workspace, active }: WorkspaceSurfaceProps) {
  const data = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const projectId = workspace.project.id;
  const { view, updateView } = useWorkspaceView(projectId);
  const requestedInitial = useRef(false);
  const tabs = useMemo(
    () => data.browserTabs.filter((tab) => tab.projectId === projectId),
    [data.browserTabs, projectId]
  );
  const focused = active && data.browserTab?.projectId === projectId ? data.browserTab : null;
  const selected = focused ?? tabs.find((tab) => tab.id === view.browserTabId) ?? tabs.at(-1);

  useEffect(() => {
    if (!active || tabs.length || requestedInitial.current) return;
    requestedInitial.current = true;
    actions.onOpenWorkspaceBrowser(projectId);
  }, [active, tabs.length, projectId, actions.onOpenWorkspaceBrowser]);

  useEffect(() => {
    if (selected && selected.id !== view.browserTabId) updateView({ browserTabId: selected.id });
  }, [selected?.id, view.browserTabId, updateView]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SessionTabStack>
        {tabs.map((tab) => (
          <SessionTabPane key={tab.id} visible={selected?.id === tab.id}>
            <BrowserTabPanel tab={tab} />
          </SessionTabPane>
        ))}
        {!tabs.length && (
          <div className="flex flex-1 items-center justify-center">
            <Button tooltip={<KeybindingTooltip label="Open browser tab" commandId="open-workspace-browser" />} onClick={() => actions.onOpenWorkspaceBrowser(projectId, "about:blank")}>Open browser tab</Button>
          </div>
        )}
      </SessionTabStack>
    </div>
  );
}
