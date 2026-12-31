import type { SettingsGroup } from "@/components/app/types/settings.types";

export interface ForgeReconnectDeps {
  startGithubOAuth: () => Promise<void>;
  openSettingsPage: (group?: SettingsGroup, title?: string) => void;
}
