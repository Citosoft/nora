import { ChangesPanelProvider } from "@/components/app/context/changesPanelContext";
import { useWorkspaceFiles } from "@/components/app/context/workspaceFilesContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { ChangesPanel as AppChangesPanel } from "@/components/app/panels/ChangesPanel";
import type { ChangesPanelProps, ChangesPanelSectionProps } from "@/components/app/types/changesPanel.types";
import { useMemo } from "react";

export const ChangesPanelSection = ({ forge, vercel, chrome, openNewThread }: ChangesPanelSectionProps) => {
  const snapshot = useCanonicalAppSnapshot();
  const { files } = useWorkspaceFiles();

  const changesPanelValue = useMemo<ChangesPanelProps>(
    () => ({
      workspace: {
        tools: snapshot?.agentCatalog ?? [],
        onOpenNewThread: openNewThread
      },
      files,
      forge,
      vercel,
      chrome,
      openNewThread
    }),
    [snapshot, openNewThread, files, forge, vercel, chrome]
  );

  return (
    <ChangesPanelProvider value={changesPanelValue}>
      <AppChangesPanel />
    </ChangesPanelProvider>
  );
};
