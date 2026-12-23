import { useMemoryWorkspace } from "@/components/app/hooks/useMemoryWorkspace";
import { WorkspaceNavigationProvider } from "@/components/app/context/workspaceNavigationContext";
import { WorkflowLaunchProvider } from "@/components/app/context/workflowLaunchContext";
import { InboxOpenProvider } from "@/components/app/context/inboxOpenContext";
import { BotInfoProvider } from "@/components/app/context/botInfoContext";
import { OrganizationsProvider } from "@/components/app/context/organizationsContext";
import { AppRootShellFrameProvider } from "@/components/app/context/appRootShellFrameContext";
import {
  AppChromeShellComposeProvider,
  AppShellLayoutProvider,
  SettingsRuntimeBuildProvider
} from "@/components/app/context/appShellBuildContexts";
import { ChromeShellPortsProvider } from "@/components/app/context/chromeShellPortsContext";
import { ChangesColumnPortsProvider } from "@/components/app/context/changesColumnPortsContext";
import { DiffAnnotationProvider } from "@/components/app/context/diffAnnotationContext";
import { ModalClusterPortsProvider } from "@/components/app/context/modalClusterPortsContext";
import { SessionCenterPortsProvider } from "@/components/app/context/sessionCenterPortsContext";
import { WorkspaceSidebarPortsProvider } from "@/components/app/context/workspaceSidebarPortsContext";
import {
  buildChangesColumnPortsFromAssembly,
  buildChromeShellPorts,
  buildModalClusterPorts,
  buildSessionCenterPortsFromAssembly,
  buildWorkspaceSidebarPortsFromAssembly
} from "@/components/app/logic/buildSignedInRegionPortsFromAssembly";
import type { SignedInShellCompositionProps } from "@/components/app/types/signedInShellComposition.types";
import { useCallback, useMemo, useState, type ReactElement } from "react";
import { createThreadForgeClient } from "@/components/app/logic/createThreadForgeClient";
import { CenterDiffProvider } from "@/components/app/context/centerDiffContext";
import { useCenterDiffController } from "@/components/app/hooks/useCenterDiffController";
import { CreateIssueDialog } from "@/components/app/dialogs/CreateIssueDialog";

/**
 * Signed-in shell: settings + region port providers (memoized assembly slices), layout + frame.
 * Keeps `AppRoot` to snapshot/hook acquisition and a single `buildAppRootSignedInProviderSlices` call site.
 */
export const SignedInShellComposition = ({
  signedIn,
  shellFrameValue,
  children
}: SignedInShellCompositionProps): ReactElement => {
  const { signedInAssemblySources, modalDialogsBuild, settingsRuntimeBuild, chromeShellCompose, shellLayout } = signedIn;
  const a = signedInAssemblySources;
  const memoryWorkspace = useMemoryWorkspace(a.core.snapshot.project?.id ?? null);
  const forgeCredentials = useMemo(() => ({
    githubToken: a.workspaceSidebarRest.githubToken,
    gitlabToken: a.workspaceSidebarRest.gitlabToken,
    gitlabHost: a.workspaceSidebarRest.gitlabHost
  }), [a.workspaceSidebarRest.githubToken, a.workspaceSidebarRest.gitlabToken, a.workspaceSidebarRest.gitlabHost]);
  const threadForge = useMemo(() => createThreadForgeClient(forgeCredentials), [forgeCredentials]);

  const [createIssueOpen, setCreateIssueOpen] = useState(false);
  const openCreateIssue = useCallback(() => setCreateIssueOpen(true), []);
  const openOrganizationsSettings = useCallback(() => a.core.openSettingsPage("organizations"), [a.core]);

  const sessionCenterPorts = useMemo(
    () => buildSessionCenterPortsFromAssembly(a, openCreateIssue),
    [a.core, a.workspaceCatalog, a.workspaceContent, a.chromeShell, a.sessionSurface, a.centerTabs, a.forge, a.forgeWorkItemMutators, a.modalExtras, openCreateIssue]
  );
  const centerDiff = useCenterDiffController({
    fullDiffOpen: a.sessionSurface.isCenterFullDiffExpanded,
    setTaskEditorState: a.workspaceContent.setTaskEditorState,
    setIsTaskBoardOpen: a.workspaceContent.setIsTaskBoardOpen,
    setIsCenterFullDiffExpanded: a.sessionSurface.setIsCenterFullDiffExpanded,
    setIsCenterDiffExpanded: a.sessionSurface.setIsCenterDiffExpanded,
    setActiveWorkspaceContentTab: a.sessionSurface.setActiveWorkspaceContentTab
  });
  const { openWorkspaceDiff, openChangeDiff } = centerDiff;
  const changesColumnPorts = useMemo(
    () => buildChangesColumnPortsFromAssembly(a, { openWorkspaceDiff, openChangeDiff }, memoryWorkspace),
    [
      openWorkspaceDiff,
      openChangeDiff,
      memoryWorkspace,
      a.core,
      a.forge,
      a.forgeWorkItemMutators,
      a.vercel,
      a.gitBranches,
      a.sessionSurface,
      a.chromeShell,
      a.changesFileHandlers,
      a.modalExtras,
      a.workspaceContent
    ]
  );
  const modalClusterPorts = useMemo(() => buildModalClusterPorts(modalDialogsBuild), [modalDialogsBuild]);
  const workspaceSidebarPorts = useMemo(
    () => buildWorkspaceSidebarPortsFromAssembly(a, chromeShellCompose, threadForge, forgeCredentials),
    [a.core, a.workspaceCatalog, a.workspaceContent, a.workspaceSidebarRest, a.chromeShell, a.sessionSurface, chromeShellCompose, threadForge, forgeCredentials]
  );
  const chromeShellPorts = useMemo(
    () => buildChromeShellPorts(chromeShellCompose, a.chromeShell),
    [chromeShellCompose, a.chromeShell]
  );

  return (
    <SettingsRuntimeBuildProvider value={settingsRuntimeBuild}>
      <DiffAnnotationProvider>
      <CenterDiffProvider value={centerDiff}>
        <SessionCenterPortsProvider value={sessionCenterPorts}>
          <ChangesColumnPortsProvider value={changesColumnPorts}>
            <ModalClusterPortsProvider value={modalClusterPorts}>
              <WorkspaceSidebarPortsProvider value={workspaceSidebarPorts}>
                <ChromeShellPortsProvider value={chromeShellPorts}>
                  <AppChromeShellComposeProvider value={chromeShellCompose}>
                    <AppShellLayoutProvider value={shellLayout}>
                      <OrganizationsProvider openSettings={openOrganizationsSettings}>
                      <AppRootShellFrameProvider value={shellFrameValue}><WorkspaceNavigationProvider><WorkflowLaunchProvider><InboxOpenProvider><BotInfoProvider>{children}</BotInfoProvider></InboxOpenProvider></WorkflowLaunchProvider></WorkspaceNavigationProvider></AppRootShellFrameProvider>
                      </OrganizationsProvider>
                      <CreateIssueDialog
                        open={createIssueOpen}
                        provider={a.forge.forgeOverview?.repo?.provider ?? "github"}
                        repoFullName={a.forge.forgeOverview?.repo?.fullName ?? null}
                        onOpenChange={setCreateIssueOpen}
                        onCreate={async (payload) => {
                          const projectId = a.core.snapshot.project?.id;
                          if (!projectId) throw new Error("Choose a workspace before creating an issue.");
                          await sessionCenterPorts.forgeItems.createIssue(projectId, payload);
                        }}
                      />
                    </AppShellLayoutProvider>
                  </AppChromeShellComposeProvider>
                </ChromeShellPortsProvider>
              </WorkspaceSidebarPortsProvider>
            </ModalClusterPortsProvider>
          </ChangesColumnPortsProvider>
        </SessionCenterPortsProvider>
      </CenterDiffProvider>
      </DiffAnnotationProvider>
    </SettingsRuntimeBuildProvider>
  );
};
