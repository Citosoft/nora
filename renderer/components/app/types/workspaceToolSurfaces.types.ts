import type { TerminalSession } from "@shared/appTypes";
import type { WorkspaceToolProps } from "./workspaceNavigation.types";

export interface WorkspaceSurfaceProps extends WorkspaceToolProps { active: boolean; }
export interface WorkspacePortsMenuProps { projectId: string; terminalId?: string; }
export interface WorkspaceEditorProps { projectId: string; active: boolean; }
export interface TerminalRenameDialogProps {
  terminal: TerminalSession | null;
  onClose: () => void;
  onRename: (terminalId: string, nextName: string) => Promise<unknown>;
}
