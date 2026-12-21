import type { WorkspaceNavigationValue } from "@/components/app/types/workspaceNavigation.types";
import type { ThreadNavigationPorts } from "@/components/app/types/thread-workspace/ports.types";

/** Go straight to Home. Selecting Threads first can focus another tab when leaving a bot chat. */
export function openRoleHome(navigation: Pick<WorkspaceNavigationValue, "closeTool" | "setPreferences">, showHome: ThreadNavigationPorts["showHome"]) {
  navigation.closeTool();
  navigation.setPreferences((current) => current.sidebarMode === "threads" ? current : { ...current, sidebarMode: "threads" });
  showHome();
}
