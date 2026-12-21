/** The environment variables that carry the OAuth client Nora supplies for each service family (ids match shared/connectors/bundledClients.ts). */
export const BUNDLED_OAUTH_ENV = {
  google: { clientId: "NORA_GOOGLE_CLIENT_ID", clientSecret: "NORA_GOOGLE_CLIENT_SECRET" }
};

export const BUNDLED_OAUTH_ENV_KEYS = Object.values(BUNDLED_OAUTH_ENV).flatMap(({ clientId, clientSecret }) => [clientId, clientSecret]);

/** The families this build has a complete client for; the window learns only these ids, never the credentials. */
export function bundledOAuthFamilies(env = process.env) {
  return Object.entries(BUNDLED_OAUTH_ENV)
    .filter(([, keys]) => env[keys.clientId]?.trim() && env[keys.clientSecret]?.trim())
    .map(([id]) => id);
}
