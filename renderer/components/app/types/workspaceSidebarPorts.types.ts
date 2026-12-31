import type { WorkspaceSidebarBuildDeps } from "@/components/app/types/workspaceSidebarBuild.types";
import type { WorkspaceUtilitiesInput } from "@/components/app/types/workspaceUtilities.types";
import type { ThreadForgeClient } from "@/components/app/types/threadForge.types";

/** Workspace sidebar region: full sidebar build deps (same shape as former `WorkspaceSidebarBuildProvider`). */
export type WorkspaceSidebarPorts = {
  onError(error: unknown): void;
  sidebarBuild: WorkspaceSidebarBuildDeps;
  utilities: WorkspaceUtilitiesInput;
  threadForge: ThreadForgeClient;
  forgeCredentials: import("@shared/appTypes").ForgeCredentials;
  recentWorkspaces: import("@shared/appTypes").RecentProject[];
  onOpenRecentWorkspace(rootPath: string, name: string): void;
  /** Where GitHub, GitLab and Vercel accounts are connected. */
  onOpenIntegrationsSettings(): void;
  onOpenHomeTriageSettings(): void;
  onOpenRemoteAccessSettings(): void;
  /** Opens Settings → Devices, at the row with this title if one is given. */
  onOpenDevicesSettings(title?: string): void;
  onOpenUpdatesSettings(): void;
};
