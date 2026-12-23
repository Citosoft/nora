import { WEB_ADMIN_CONFIG_PATH, webAdminConfigSchema } from "@shared/org-server/webAdmin";
import type { WebAdminConfig } from "@shared/types/org-server/webAdmin.types";

export async function loadWebAdminConfig(): Promise<WebAdminConfig> {
  const response = await fetch(WEB_ADMIN_CONFIG_PATH);
  if (!response.ok) throw new Error(`Settings request failed with ${response.status}`);
  return webAdminConfigSchema.parse(await response.json());
}
