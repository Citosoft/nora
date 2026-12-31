import type { AppToast } from "@/components/app/types/appToast.types";

export type GitHubStarPromptOutcome = "dismissed" | "starred";

export interface GitHubStarPromptState {
  activeUsageMs: number;
  activeDays: string[];
  outcome: GitHubStarPromptOutcome | null;
  resolvedAtMs: number | null;
}

export interface GitHubStarPromptStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GitHubStarPromptToastHandlers {
  onStar: () => void;
  onDismiss: () => void;
}

export type GitHubStarPromptToast = Omit<AppToast, "id">;

export interface ShowGitHubStarPromptPreviewToastArgs {
  showToast: (toast: Omit<AppToast, "id">) => number;
  dismissToast: (toastId: number) => void;
  openExternalUrl: (url: string) => Promise<void>;
}

export interface ShowGitHubStarPromptToastArgs extends ShowGitHubStarPromptPreviewToastArgs {
  storage?: GitHubStarPromptStorage | null;
  now?: () => number;
  onResolved?: (outcome: GitHubStarPromptOutcome) => void;
}

export interface UseGitHubStarPromptArgs {
  showToast: (toast: Omit<AppToast, "id">) => number;
  dismissToast: (toastId: number) => void;
  openExternalUrl?: (url: string) => Promise<void>;
}
