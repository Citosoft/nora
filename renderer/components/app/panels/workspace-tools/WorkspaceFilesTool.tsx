import { useWorkspaceSessionPanelActions, useWorkspaceSessionPanelData } from "@/components/app/context/workspaceSessionPanelContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useFileEditorAgentSendTargets } from "@/components/app/hooks/useFileEditorAgentSendTargets";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { filterFilesModeEditorTabs, resolveActiveFilesModeTab, resolveFilesCenterView } from "@/components/app/logic/filesCenter";
import { isWorkspaceSpecMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import { CenterFullDiff } from "@/components/app/panels/CenterFullDiff";
import { DiffViewer } from "@/components/app/panels/DiffViewer";
import { FileEditorPanel } from "@/components/app/panels/FileEditorPanel";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import type { WorkspaceSurfaceProps } from "@/components/app/types/workspaceToolSurfaces.types";

/** Files mode center: the open file's editor, or the diff opened from the changes list, kept mounted so edits survive switching. */
export function WorkspaceFilesTool({ workspace }: WorkspaceSurfaceProps) {
  const projectId = workspace.project.id;
  const data = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const { closeTool } = useWorkspaceNavigation();
  const snapshot = useCanonicalAppSnapshot();
  const agentSendTargets = useFileEditorAgentSendTargets(projectId);
  const tabs = filterFilesModeEditorTabs(data.fileEditorState?.tabs ?? [], projectId);
  const activeFileTab = resolveActiveFilesModeTab(tabs, data.fileEditorState?.activePath);
  const view = resolveFilesCenterView({
    activeWorkspaceContentTab: data.activeWorkspaceContentTab,
    isDiffExpanded: data.isDiffExpanded,
    isFullDiffExpanded: data.isFullDiffExpanded,
    selectedDiffChange: data.selectedDiffChange,
    activeFileTab
  });
  const showsDiff = view.kind === "diff-full" || view.kind === "diff-file";

  if (view.kind === "empty") {
    return (
      <div className="flex h-full flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Open a file from the tree, or a change from the changes list, to see it here.
      </div>
    );
  }

  // The stack's panes are absolutely positioned, so it needs a sized flex parent or it collapses to no height.
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
    <SessionTabStack>
      {activeFileTab && (
        <SessionTabPane visible={!showsDiff}>
          <FileEditorPanel
            tabs={tabs}
            activePath={activeFileTab.path}
            title="File editor"
            showTabStrip={false}
            agentSendTargets={agentSendTargets}
            onExitFileEditorForAgentHandoff={() => { closeTool(); actions.onExitSplitView(); }}
            onChange={(content) => actions.onChangeFileEditorTabContent(activeFileTab.path, content)}
            onSave={() => actions.onSaveFileEditorTab(activeFileTab.path)}
            onRevert={() => actions.onRevertFileEditorTab(activeFileTab.path)}
            onClose={() => actions.onCloseFileEditorTab(activeFileTab.path)}
            onOpenFileEditor={actions.onOpenFileEditor}
            onGenerateTasks={isWorkspaceSpecMarkdownPath(activeFileTab.path)
              ? () => actions.onGenerateTasksFromSpec(projectId, activeFileTab.path)
              : null}
          />
        </SessionTabPane>
      )}
      {view.kind === "diff-full" && (
        <SessionTabPane visible>
          <CenterFullDiff snapshotChanges={snapshot?.changes ?? []} resolvedTheme={data.resolvedTheme} />
        </SessionTabPane>
      )}
      {view.kind === "diff-file" && (
        <SessionTabPane visible>
          <DiffViewer change={view.change} expanded resolvedTheme={data.resolvedTheme} onClose={actions.onCloseExpandedDiff} />
        </SessionTabPane>
      )}
    </SessionTabStack>
    </div>
  );
}
