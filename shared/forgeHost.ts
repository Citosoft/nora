const DEFAULT_GITLAB_HOST = "gitlab.com";

/** Normalizes a user-entered GitLab host or URL to its lowercase hostname/port, or null when blank. */
export function normalizeGitlabHost(candidate: string | null | undefined): string | null {
  const trimmed = candidate?.trim();
  if (!trimmed) {
    return null;
  }
  const withScheme = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    return parsed.host.toLowerCase() || null;
  } catch {
    const host = trimmed.replace(/^https?:\/\//i, "").split("/")[0]?.trim().toLowerCase();
    return host || null;
  }
}

export function resolveGitlabHost(candidate: string | null | undefined): string {
  return normalizeGitlabHost(candidate) ?? DEFAULT_GITLAB_HOST;
}

export function buildGitlabPersonalAccessTokensUrl(host: string | null | undefined): string {
  return `https://${resolveGitlabHost(host)}/-/user_settings/personal_access_tokens`;
}
