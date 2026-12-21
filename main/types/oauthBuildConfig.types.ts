/** The OAuth settings baked into a build (`scripts/generate-oauth-build-config.mjs`), or read from the environment in development. */
export type OAuthBuildConfigKey =
  | "NORA_GITHUB_CLIENT_ID"
  | "NORA_GITHUB_OAUTH_HOST"
  | "NORA_GITLAB_CLIENT_ID"
  | "NORA_GITLAB_OAUTH_HOST"
  | "NORA_GOOGLE_CLIENT_ID"
  | "NORA_GOOGLE_CLIENT_SECRET";
export type OAuthBuildConfig = Partial<Record<OAuthBuildConfigKey, string>>;
