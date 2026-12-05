import { createContext, useContext, useMemo, type ReactElement } from "react";
import { useWorkspaceFilesSlice } from "@/components/app/hooks/useWorkspaceFilesSlice";
import type { WorkspaceFilesProviderProps, WorkspaceFilesValue } from "@/components/app/types/workspaceFiles.types";

const WorkspaceFilesContext = createContext<WorkspaceFilesValue | null>(null);

/** Shares one workspace file tree between the changes column and the Files sidebar. */
export function WorkspaceFilesProvider({ fileHandlers, activePath, children }: WorkspaceFilesProviderProps): ReactElement {
  const files = useWorkspaceFilesSlice(fileHandlers);
  const value = useMemo<WorkspaceFilesValue>(() => ({ files, activePath }), [activePath, files]);
  return <WorkspaceFilesContext.Provider value={value}>{children}</WorkspaceFilesContext.Provider>;
}

export function useWorkspaceFiles(): WorkspaceFilesValue {
  const value = useContext(WorkspaceFilesContext);
  if (!value) {
    throw new Error("useWorkspaceFiles must be used within WorkspaceFilesProvider.");
  }
  return value;
}

export function useOptionalWorkspaceFiles(): WorkspaceFilesValue | null {
  return useContext(WorkspaceFilesContext);
}
