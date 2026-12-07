import { useOptionalSettingsRuntimeBuildDeps } from "@/components/app/context/appShellBuildContexts";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import type { ObsidianWorkspaceBinding } from "@shared/types/obsidian/settings.types";

/**
 * Triggers a one-time setup dialog when the user opens a project workspace for the first time
 * while Obsidian integration is enabled with at least one connected vault.
 */
export function useObsidianWorkspaceSetupPrompt(blocked: boolean) {
  const { state } = useThreadCenterPorts();
  const settingsDeps = useOptionalSettingsRuntimeBuildDeps();
  const obsidian = settingsDeps?.appSettings.obsidian;
  const workspace = state.boot.workspaces.find((entry) => entry.id === state.layout.focusedWorkspaceId) ?? null;

  const isEligible = Boolean(
    !blocked &&
    !state.loading &&
    settingsDeps &&
    obsidian &&
    obsidian.enabled &&
    obsidian.vaults.length > 0 &&
    workspace &&
    workspace.kind !== "personal" &&
    !obsidian.workspaceBindings[workspace.id] &&
    !obsidian.promptedWorkspaceIds.includes(workspace.id)
  );

  const markPromptedAndSave = (binding: ObsidianWorkspaceBinding | null): void => {
    if (!settingsDeps || !obsidian || !workspace) return;
    const nextPrompted = obsidian.promptedWorkspaceIds.includes(workspace.id)
      ? obsidian.promptedWorkspaceIds
      : [...obsidian.promptedWorkspaceIds, workspace.id];
    const nextBindings = { ...obsidian.workspaceBindings };
    if (binding) {
      nextBindings[workspace.id] = binding;
    } else {
      delete nextBindings[workspace.id];
    }
    void settingsDeps.updateObsidian({
      workspaceBindings: nextBindings,
      promptedWorkspaceIds: nextPrompted
    }).catch(settingsDeps.captureError);
  };

  return {
    open: isEligible,
    workspace,
    obsidian: obsidian ?? null,
    save: (binding: ObsidianWorkspaceBinding | null) => markPromptedAndSave(binding),
    dismiss: () => markPromptedAndSave(null)
  };
}
