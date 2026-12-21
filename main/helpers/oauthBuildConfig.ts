import fs from "node:fs";
import path from "node:path";
import type { OAuthBuildConfig, OAuthBuildConfigKey } from "@main/types/oauthBuildConfig.types";

const OAUTH_BUILD_CONFIG_PATH = path.resolve(__dirname, "..", "runtime", "oauth-build-config.json");

let cached: OAuthBuildConfig | null = null;

function buildConfig(): OAuthBuildConfig {
  if (cached) return cached;
  try { cached = JSON.parse(fs.readFileSync(OAUTH_BUILD_CONFIG_PATH, "utf8")) as OAuthBuildConfig; }
  catch { cached = {}; }
  return cached;
}

/** A value baked into the build, falling back to the environment for runs without a generated config. */
export function readOAuthConfigValue(key: OAuthBuildConfigKey): string {
  return buildConfig()[key] ?? process.env[key] ?? "";
}
