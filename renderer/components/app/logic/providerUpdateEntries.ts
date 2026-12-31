import type { ProviderUpdateEntry, ProviderUpdateStatus } from "@/components/app/types/providerUpdateToasts.types";
import type { ProviderUpdateNotice } from "@shared/types/provider/update.types";
import type { Software } from "@shared/types/software-updates/software.types";

/** The providers with a newer release that can be installed from here. */
export function readUpdateNotices({ providers }: Pick<Software, "providers">): ProviderUpdateNotice[] {
  return providers.flatMap(({ id, label, version, latest, update }) =>
    update.status === "available" && version !== null && latest !== null ? [{ toolId: id, label, installedVersion: version, latestVersion: latest }] : []);
}

export function createProviderUpdateEntries(notices: readonly ProviderUpdateNotice[]): ProviderUpdateEntry[] {
  return notices.map((notice) => ({ notice, status: "toast" }));
}

/** Moves one provider to `status`; an update already started is never demoted back to dismissed. */
export function setProviderUpdateStatus(entries: readonly ProviderUpdateEntry[], toolId: string, status: ProviderUpdateStatus): ProviderUpdateEntry[] {
  return entries.map((entry) =>
    entry.notice.toolId !== toolId || entry.status === "updating" ? entry : { ...entry, status }
  );
}

/** Leaves out providers updated since, for example from Settings. */
export function selectDismissedNotices(entries: readonly ProviderUpdateEntry[], software: Pick<Software, "providers"> | null): ProviderUpdateNotice[] {
  const outdated = new Set(software ? readUpdateNotices(software).map((notice) => notice.toolId) : []);
  return entries.filter((entry) => entry.status === "dismissed" && outdated.has(entry.notice.toolId)).map((entry) => entry.notice);
}
