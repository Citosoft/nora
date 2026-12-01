import type {
  AppState,
  CloneWorkspaceProgressPayload
} from "@shared/appTypes";
import type { BrowserWindow } from "electron";

export interface GitHubCloneControllerDeps {
  getMainWindow: () => BrowserWindow | null;
  withSnapshot: (action: () => Promise<AppState>) => Promise<AppState>;
  selectProject: (projectRoot: string) => Promise<AppState>;
  notifyCloneProgress: (payload: CloneWorkspaceProgressPayload) => void;
}
