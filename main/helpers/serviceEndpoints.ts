import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { normalizeServerOrigin } from "@shared/org-server/serverTokens";
import { DEFAULT_CONTROL_PLANE_URL } from "@shared/remote-access/constants";
import type { CloudOrgServerEndpoint } from "@main/types/serviceEndpoints.types";

const DEFAULT_CLOUD_ORG_NAME = "Nora Cloud";
const DEV_CLOUD_ORG_NAME = "Nora Cloud (Dev)";

function normalizeHttpsOrigin(value: string): string | null {
  const origin = normalizeServerOrigin(value);
  return origin !== null && origin.startsWith("https://") ? origin : null;
}

/**
 * Endpoint env overrides are strictly limited to development launches so a local environment variable
 * can never redirect a packaged production app's Clerk session token to an untrusted control plane.
 */
export function isDevServiceOverrideAllowed(isPackaged: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  return !isPackaged || env.NORA_DEV_WATCH === "1";
}

/**
 * Resolves the Nora control-plane (`remote-api`) origin. Packaged non-dev builds always use production;
 * development launches can point `.env` at a hosted dev Worker matching the dev Clerk instance.
 */
export function resolveControlPlaneOrigin(env: NodeJS.ProcessEnv = process.env, allowOverrides = false): string {
  if (!allowOverrides) return DEFAULT_CONTROL_PLANE_URL;
  const raw = env.NORA_CONTROL_PLANE_URL?.trim();
  if (!raw) return DEFAULT_CONTROL_PLANE_URL;
  const origin = normalizeHttpsOrigin(raw);
  if (origin === null) {
    throw new Error(`Invalid NORA_CONTROL_PLANE_URL "${raw}". Expected an exact https origin such as https://remote-api-dev.withnora.run.`);
  }
  return origin;
}

/**
 * Resolves the built-in Nora Cloud organisation server. Overriding `NORA_ORG_SERVER_URL` in development lets
 * dev builds target a hosted dev org server (or local `wrangler dev`) without touching production organisations.
 */
export function resolveCloudOrgServer(env: NodeJS.ProcessEnv = process.env, allowOverrides = false): CloudOrgServerEndpoint {
  if (!allowOverrides) return { origin: NORA_CLOUD_ORG_SERVER_URL, name: DEFAULT_CLOUD_ORG_NAME };
  const raw = env.NORA_ORG_SERVER_URL?.trim();
  const origin = raw ? normalizeServerOrigin(raw) : NORA_CLOUD_ORG_SERVER_URL;
  if (origin === null) {
    throw new Error(`Invalid NORA_ORG_SERVER_URL "${raw}". Expected an exact https origin or loopback http origin.`);
  }
  const explicitName = env.NORA_ORG_SERVER_NAME?.trim();
  const name = explicitName || (origin === NORA_CLOUD_ORG_SERVER_URL ? DEFAULT_CLOUD_ORG_NAME : DEV_CLOUD_ORG_NAME);
  return { origin, name };
}
