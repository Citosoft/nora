import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { SettingRow, SettingsSectionHeader, ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { Select } from "@/components/ui/select";
import { APP_SHORT_NAME } from "@shared/appMeta";
import type { AppSettings } from "@shared/appTypes";
import { LayoutDashboard } from "lucide-react";

export function WorkbenchSettingsSection() {
  const {
    workbenchLayout,
    updateWorkbenchLayout,
    appSettings,
    updateDefaultSplitViewGrid,
    updateRememberLastSplitViewPerWorkspace,
    updateConfirmSplitViewDelete,
    updateShowWorkspaceSessionTabs
  } = useSettingsRuntime();
  const { preferences: sidebarPreferences, setPreferences: setSidebarPreferences } = useWorkspaceNavigation();

  return (
    <div className="max-w-4xl">
      <SettingsSectionHeader
        title="Workbench"
        description={`Tune project layout and view behavior in ${APP_SHORT_NAME}.`}
        icon={LayoutDashboard}
      />
      <SettingRow
        title="Projects Sidebar"
        description="Start with the projects sidebar collapsed."
        control={
          <ToggleButton
            checked={workbenchLayout.isWorkspaceSidebarCollapsed}
            onChange={(checked) => updateWorkbenchLayout({ isWorkspaceSidebarCollapsed: checked })}
            label={workbenchLayout.isWorkspaceSidebarCollapsed ? "Collapsed" : "Expanded"}
          />
        }
      />
      <SettingRow
        title="Sidebar Rail Hover Preview"
        description="Slide open a mode's sidebar when hovering its icon in the rail."
        control={
          <ToggleButton
            checked={sidebarPreferences.sidebarRailHoverPreview}
            onChange={(checked) => setSidebarPreferences((current) => ({ ...current, sidebarRailHoverPreview: checked }))}
            label={sidebarPreferences.sidebarRailHoverPreview ? "Enabled" : "Disabled"}
          />
        }
      />
      <SettingRow
        title="Changes Panel"
        description="Start with the changes panel collapsed."
        control={
          <ToggleButton
            checked={workbenchLayout.isChangesSidebarCollapsed}
            onChange={(checked) => updateWorkbenchLayout({ isChangesSidebarCollapsed: checked })}
            label={workbenchLayout.isChangesSidebarCollapsed ? "Collapsed" : "Expanded"}
          />
        }
      />
      <SettingRow
        title="Agent CLIs Section"
        description="Keep the agent CLI section collapsed in the projects sidebar."
        control={
          <ToggleButton
            checked={workbenchLayout.isCliSectionCollapsed}
            onChange={(checked) => updateWorkbenchLayout({ isCliSectionCollapsed: checked })}
            label={workbenchLayout.isCliSectionCollapsed ? "Collapsed" : "Expanded"}
          />
        }
      />
      <SettingRow
        title="Specs Section"
        description="Keep the specs section collapsed in the projects sidebar."
        control={
          <ToggleButton
            checked={workbenchLayout.isSpecsSectionCollapsed}
            onChange={(checked) => updateWorkbenchLayout({ isSpecsSectionCollapsed: checked })}
            label={workbenchLayout.isSpecsSectionCollapsed ? "Collapsed" : "Expanded"}
          />
        }
      />
      <SettingRow
        title="Local Terminal Dock"
        description="Hide the local terminal until you open it from the sidebar."
        control={
          <ToggleButton
            checked={workbenchLayout.isLocalTerminalDockCollapsed}
            onChange={(checked) => updateWorkbenchLayout({ isLocalTerminalDockCollapsed: checked })}
            label={workbenchLayout.isLocalTerminalDockCollapsed ? "Hidden" : "Visible"}
          />
        }
      />
      <SettingRow
        title="Default Split View Grid"
        description="Choose the grid preset new split views start with."
        control={
          <Select
            value={`${appSettings.defaultSplitViewGridColumns}x${appSettings.defaultSplitViewGridRows}`}
            onChange={(event) => {
              const [gridColumns, gridRows] = event.target.value.split("x").map((value) => Number.parseInt(value, 10));
              updateDefaultSplitViewGrid(
                gridColumns as AppSettings["defaultSplitViewGridColumns"],
                gridRows as AppSettings["defaultSplitViewGridRows"]
              );
            }}
          >
            <option value="2x1">2 x 1</option>
            <option value="1x2">1 x 2</option>
            <option value="2x2">2 x 2</option>
            <option value="3x2">3 x 2</option>
            <option value="4x2">4 x 2</option>
          </Select>
        }
      />
      <SettingRow
        title="Remember Last Split View"
        description="Reopen each project with its last active split view instead of always returning to the focused session."
        control={
          <ToggleButton
            checked={appSettings.rememberLastSplitViewPerWorkspace}
            onChange={updateRememberLastSplitViewPerWorkspace}
            label={appSettings.rememberLastSplitViewPerWorkspace ? "Enabled" : "Disabled"}
          />
        }
      />
      <SettingRow
        title="Confirm Split View Delete"
        description="Ask for confirmation before deleting a saved split view."
        control={
          <ToggleButton
            checked={appSettings.confirmSplitViewDelete}
            onChange={updateConfirmSplitViewDelete}
            label={appSettings.confirmSplitViewDelete ? "Enabled" : "Disabled"}
          />
        }
      />
      <SettingRow
        title="Project Session Tabs"
        description="Show thread, terminal and other session tabs in the title bar."
        control={
          <ToggleButton
            checked={appSettings.showWorkspaceSessionTabs}
            onChange={updateShowWorkspaceSessionTabs}
            label={appSettings.showWorkspaceSessionTabs ? "Enabled" : "Disabled"}
          />
        }
      />
    </div>
  );
}
