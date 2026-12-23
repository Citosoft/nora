import type { OrgSummary } from "@shared/types/org-server/organizations.types";

const KEY = "nora-admin:last-org";

/** Browsers can refuse storage; the console then just opens the first organisation. */
export function rememberOrg(orgId: string): void {
  try { localStorage.setItem(KEY, orgId); } catch { return; }
}

export function preferredOrg(orgs: readonly OrgSummary[]): OrgSummary | null {
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { saved = null; }
  return orgs.find((org) => org.id === saved) ?? orgs[0] ?? null;
}
