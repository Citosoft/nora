import { useExperience } from "@/components/app/hooks/useExperience";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { availableWorkspaceTools, defaultWorkspaceToolPins, reorderWorkspaceToolPins, toggleWorkspaceToolPin, workspaceToolPins, wouldWorkspaceToolPinMoveChangeOrder } from "@/components/app/logic/workspace-navigation/tools";
import type { WorkspaceToolId, WorkspaceToolPinPlacement, WorkspaceToolPinsState } from "@/components/app/types/workspaceNavigation.types";

/** One source for a workspace's rail pins: saved pins once you've changed any, otherwise the work role's defaults. */
export function useWorkspaceToolPins(projectId: string, git: boolean): WorkspaceToolPinsState {
  const navigation = useWorkspaceNavigation();
  const { boot } = useNativeRuntimePorts();
  const role = boot.personalization.defaultRole;
  const experience = useExperience();
  const pinKey = experience === "work" ? `work:${projectId}` : projectId;
  const defaults: readonly WorkspaceToolId[] = experience === "work" ? ["workflows", "tasks", "documents"] : defaultWorkspaceToolPins(role?.id ?? null);
  const available = availableWorkspaceTools(git, experience);
  return {
    available,
    pins: workspaceToolPins(available, navigation.preferences.toolPins[pinKey], defaults),
    togglePin: (tool: WorkspaceToolId) => navigation.setPreferences((current) => ({
      ...current,
      toolPins: { ...current.toolPins, [pinKey]: toggleWorkspaceToolPin(current.toolPins[pinKey] ?? defaults, tool) }
    })),
    reorderPin: (source: WorkspaceToolId, target: WorkspaceToolId, placement: WorkspaceToolPinPlacement) => navigation.setPreferences((current) => {
      const visible = workspaceToolPins(available, current.toolPins[pinKey], defaults);
      if (!wouldWorkspaceToolPinMoveChangeOrder(visible, source, target, placement)) return current;
      const base = current.toolPins[pinKey] ?? defaults;
      return {
        ...current,
        toolPins: { ...current.toolPins, [pinKey]: reorderWorkspaceToolPins(base, source, target, placement) }
      };
    })
  };
}
