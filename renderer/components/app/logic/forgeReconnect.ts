import { GITLAB_TOKEN_SETTING, VERCEL_TOKEN_SETTING } from "@/components/app/constants/integrationsSettings";
import type { ForgeReconnectDeps } from "@/components/app/types/forgeReconnect.types";
import type { OAuthProvider } from "@shared/appTypes";

/**
 * Routes a forge connect or reconnect action to the provider's current setup flow:
 * GitHub uses OAuth, while GitLab and Vercel use personal access tokens in Settings → Integrations.
 */
export async function runForgeReconnectAction(
  provider: OAuthProvider,
  deps: ForgeReconnectDeps
): Promise<void> {
  if (provider === "gitlab") {
    deps.openSettingsPage(GITLAB_TOKEN_SETTING.group, GITLAB_TOKEN_SETTING.title);
    return;
  }
  if (provider === "vercel") {
    deps.openSettingsPage(VERCEL_TOKEN_SETTING.group, VERCEL_TOKEN_SETTING.title);
    return;
  }
  await deps.startGithubOAuth();
}
