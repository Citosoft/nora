import { useExperience } from "@/components/app/hooks/useExperience";
import { ModelSetup } from "./ModelSetup";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { SettingRow, SettingsSectionHeader, ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { WorkRoleSetting } from "@/components/app/panels/settings/WorkRoleSetting";
import { IdeBadge } from "@/components/app/shared/IdeBadge";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { Select } from "@/components/ui/select";
import { APP_SHORT_NAME } from "@shared/appMeta";
import type { AppSettings } from "@shared/appTypes";
import { ChevronDown, Code2, SlidersHorizontal } from "lucide-react";
import { useMemo } from "react";

export function GeneralSettingsSection() {
  const work = useExperience() === "work";
  const {
    missingOptionalStartupDependencyCount,
    openStartupDependenciesDialog,
    installedIdes,
    defaultIdeId,
    updateDefaultIde,
    appSettings,
    updateWorkspaceStateStorageMode,
    updateDefaultAgentLaunchTarget,
    updateAgentCompletionNotifications,
    updateOtherComputerNotifications,
    updatePhonePushNotifications
  } = useSettingsRuntime();
  const selectedDefaultIdeId = useMemo(
    () => (defaultIdeId && installedIdes.some((ide) => ide.id === defaultIdeId) ? defaultIdeId : ""),
    [defaultIdeId, installedIdes]
  );
  const selectedDefaultIde = useMemo(
    () => installedIdes.find((ide) => ide.id === selectedDefaultIdeId) ?? null,
    [installedIdes, selectedDefaultIdeId]
  );

  return (
    <div className="max-w-4xl">
      <SettingsSectionHeader
        title="General"
        description="Your work role, models and preferences."
        icon={SlidersHorizontal}
      />
      <WorkRoleSetting />
      <ModelSetup />
      {!work && <>
      {missingOptionalStartupDependencyCount > 0 ? (
        <SettingRow
          title="Optional Startup Dependencies"
          description={`${missingOptionalStartupDependencyCount} optional startup ${missingOptionalStartupDependencyCount === 1 ? "dependency is" : "dependencies are"} missing. Open the dependency checklist to review install guidance.`}
          control={
            <Button variant="outline" size="sm" onClick={openStartupDependenciesDialog}>
              Review dependencies
            </Button>
          }
        />
      ) : null}
      <SettingRow
        title="Default IDE"
        description={`Choose which installed IDE ${APP_SHORT_NAME} should preselect from the title bar. If that IDE is unavailable, ${APP_SHORT_NAME} falls back to the first detected IDE.`}
        control={
          <div className="space-y-3">
            {installedIdes.length ? (
              <PopoverMenu
                align="end"
                label="Default IDE"
                widthClassName="w-[280px]"
                trigger={(
                  <button
                    type="button"
                    className="form-control-surface flex h-10 w-full items-center justify-between rounded-[5px] border px-3 py-2 text-sm ring-offset-background transition"
                    aria-label="Choose default IDE"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {selectedDefaultIde ? (
                        <IdeBadge ide={selectedDefaultIde} className="size-4" iconClassName="size-2.5" />
                      ) : (
                        <Code2 className="size-4 text-primary" />
                      )}
                      <span className="truncate">
                        {selectedDefaultIde ? selectedDefaultIde.name : "Use automatic selection"}
                      </span>
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                )}
              >
                <PopoverMenuItem onSelect={() => updateDefaultIde(null)}>
                  <Code2 className="size-4 text-primary" />
                  <span className="truncate">Use automatic selection</span>
                  {!selectedDefaultIde ? (
                    <span className="ml-auto rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                      Current
                    </span>
                  ) : null}
                </PopoverMenuItem>
                {installedIdes.map((ide) => (
                  <PopoverMenuItem key={ide.id} onSelect={() => updateDefaultIde(ide.id)}>
                    <IdeBadge ide={ide} className="size-4" iconClassName="size-2.5" />
                    <span className="truncate">{ide.name}</span>
                    {selectedDefaultIde?.id === ide.id ? (
                      <span className="ml-auto rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                        Current
                      </span>
                    ) : null}
                  </PopoverMenuItem>
                ))}
              </PopoverMenu>
            ) : (
              <button
                type="button"
                disabled
                className="form-control-surface flex h-10 w-full items-center justify-between rounded-[5px] border px-3 py-2 text-sm opacity-60"
                aria-label="No IDEs detected"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Code2 className="size-4 text-primary" />
                  <span className="truncate">No IDEs detected</span>
                </span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </button>
            )}
            <Button variant="outline" size="sm" onClick={() => updateDefaultIde(null)} disabled={!defaultIdeId}>
              Clear default IDE
            </Button>
          </div>
        }
      />
      <SettingRow
        title="Project State Location"
        description="Choose whether Nora stores project state such as tasks, specs, notes, task boards, and split views in your home `.nora` folder or in each repository's `.nora` folder."
        control={(
          <Select
            value={appSettings.workspaceStateStorageMode}
            onChange={(event) => updateWorkspaceStateStorageMode(event.target.value as AppSettings["workspaceStateStorageMode"])}
          >
            <option value="repo">Inside each repo (.nora)</option>
            <option value="home">In home directory (~/.nora)</option>
          </Select>
        )}
      />
      <SettingRow
        title="Default Agent Launch Target"
        description="Choose which launch target Nora preselects in the New agent dialog when no explicit target is provided."
        control={(
          <Select
            value={appSettings.defaultAgentLaunchTarget}
            onChange={(event) => updateDefaultAgentLaunchTarget(event.target.value as AppSettings["defaultAgentLaunchTarget"])}
          >
            <option value="current-branch">Current branch</option>
            <option value="new">New worktree</option>
            <option value="existing">Existing worktree</option>
            <option value="branch-existing">Checkout existing branch</option>
            <option value="branch-new">Create and checkout new branch</option>
          </Select>
        )}
      />
      </>}
      <SettingRow
        title="Desktop notifications"
        description={`While ${APP_SHORT_NAME} is not focused, notify when a thread or bot is waiting for your approval or answer, or an agent finishes a burst of work. Clicking a waiting notification opens that thread.`}
        control={
          <ToggleButton
            checked={appSettings.agentCompletionNotificationsEnabled}
            onChange={updateAgentCompletionNotifications}
            label={appSettings.agentCompletionNotificationsEnabled ? "Enabled" : "Disabled"}
          />
        }
      />
      <SettingRow
        title="Notifications from other computers"
        description={appSettings.agentCompletionNotificationsEnabled
          ? "Also notify here when one of your other computers needs you."
          : "Turn on desktop notifications to also be told when one of your other computers needs you."}
        control={
          <ToggleButton
            checked={appSettings.otherComputerNotificationsEnabled}
            disabled={!appSettings.agentCompletionNotificationsEnabled}
            onChange={updateOtherComputerNotifications}
            label={appSettings.otherComputerNotificationsEnabled ? "Enabled" : "Disabled"}
          />
        }
      />
      <SettingRow
        title="Notify my phone"
        description="Send a push to your phone when a thread finishes or needs you."
        control={
          <ToggleButton
            checked={appSettings.phonePushNotificationsEnabled}
            onChange={updatePhonePushNotifications}
            label={appSettings.phonePushNotificationsEnabled ? "Enabled" : "Disabled"}
          />
        }
      />
    </div>
  );
}
