import type { AppModalDialogsBuildDeps } from "@/components/app/types/appModalDialogsBuild.types";
import type { AppShellSignedInAssemblySources } from "@/components/app/types/appShellSignedInAssemblySources.types";

type SignedInModalDialogsAssemblySlice = Pick<
  AppShellSignedInAssemblySources,
  "workspaceContent" | "core" | "modalExtras" | "workspaceCatalog" | "forge" | "gitBranches"
>;

export const assembleSignedInModalDialogsBuild = (s: SignedInModalDialogsAssemblySlice): AppModalDialogsBuildDeps => {
  const { core, modalExtras, workspaceCatalog, forge, gitBranches } = s;
  const { handleCreateForgePullRequest } = forge;

  return {
    ...core,
    createTaskDialog: s.workspaceContent.createTaskDialog,
    ...modalExtras,
    workspaceTasks: workspaceCatalog.workspaceTasks,
    forgeOverview: forge.forgeOverview,
    handleCreateForgePullRequest,
    openComputerWorkspaceModal: core.openComputerWorkspaceModal,
    activeBranch: gitBranches.activeBranch,
    parentRepoBranch: gitBranches.parentRepoBranch
  };
};
