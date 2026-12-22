import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";

/** Where a new chat will run, chosen from the same menu as the computer. */
export interface WorkspaceChoice {
  workspaces: readonly RemoteProject[];
  selected: RemoteProject | null;
  onSelect: (workspaceId: string) => void;
}

export interface ComputerPillProps {
  runtimeId: string;
  workspace?: WorkspaceChoice;
}

export interface ComputerMenuProps {
  /** The computer whose chats are showing; it gets the checkmark. */
  currentRuntimeId: string;
  workspace?: WorkspaceChoice | undefined;
  visible: boolean;
  onClose: () => void;
}
