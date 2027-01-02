import { connectionProblem } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteHost, RemoteRuntimesState } from "@/components/app/types/remoteRuntimes.types";
import type { ComputerSoftware, ComputerUpdates, NoraSoftware, ServerNoraUpdate, SoftwareUpdatesState, UpdatesSummary } from "@/components/app/types/softwareUpdates.types";
import { isNewerVersion } from "@shared/semanticVersion";
import type { AppSoftware, ProviderSoftware } from "@shared/types/software-updates/software.types";

const NORA_READY: ReadonlySet<NoraSoftware["status"]> = new Set(["available", "server-available", "failed"]);
const NORA_BUSY: ReadonlySet<NoraSoftware["status"]> = new Set(["waiting", "updating", "downloading"]);
const NORA_OUTDATED: ReadonlySet<NoraSoftware["status"]> = new Set(["available", "manual", "server-available", "failed"]);

const appNora = (app: AppSoftware): NoraSoftware => ({ version: app.version, latest: app.latest, ...(app.status === "manual" ? { status: "manual", releaseUrl: app.releaseUrl } : { status: app.status }) });

/** This app updates a server over SSH where it knows the address. Otherwise the server may be able to update itself. */
function serverNora({ version, update }: RemoteHost["runtime"], progress: ServerNoraUpdate | undefined, app: AppSoftware | null): NoraSoftware {
  const versions = { version, latest: update?.to ?? null };
  if (progress?.status === "waiting" || progress?.status === "updating") return { ...versions, status: progress.status };
  if (app && !update?.target && (app.status === "available" || app.status === "downloading")) return appNora(app);
  if (!update) return { ...versions, status: version === null ? "unknown" : "current" };
  return progress?.status === "failed" ? { ...versions, status: "failed", message: progress.message, target: update.target } : { ...versions, status: "server-available", target: update.target };
}
/** A desktop too old to say more than its version is compared with this one's. */
function olderDesktopNora(version: string | null, ownVersion: string | null): NoraSoftware {
  if (version === null || ownVersion === null) return { version, latest: null, status: "unknown" };
  return isNewerVersion(version, ownVersion) ? { version, latest: ownVersion, status: "manual", releaseUrl: null } : { version, latest: null, status: "current" };
}

const outdated = ({ version, latest }: ProviderSoftware): boolean => version !== null && latest !== null && isNewerVersion(version, latest);

function describe(base: Pick<ComputerUpdates, "computer" | "name" | "environment" | "away" | "nora">, read: ComputerSoftware | undefined, notice: string | null): ComputerUpdates {
  const providers = read?.software?.providers ?? [];
  const providerIds = base.away ? [] : providers.filter((provider) => provider.update.status === "available"
    // One that failed is worth another try only while there is something newer.
    || (provider.update.status === "failed" && outdated(provider))).map(({ id }) => id);
  const byHand = base.away ? 0 : providers.filter((provider) => provider.update.status === "manual" && outdated(provider)).length;
  const target = base.nora.status === "server-available" || base.nora.status === "failed" ? base.nora.target : undefined;
  const reachable = base.away === null || base.nora.status === "server-available" || base.nora.status === "failed";
  return { ...base, providers, providerIds, checkedAt: read?.software?.checkedAt ?? null, loading: read?.loading ?? false, notice: read?.error ?? notice,
    noraReady: reachable && NORA_READY.has(base.nora.status) && target !== null, available: providerIds.length + byHand + (reachable && NORA_OUTDATED.has(base.nora.status) ? 1 : 0) };
}

/** Every computer on the account, this one first, with what each runs. */
export function listComputerUpdates(state: SoftwareUpdatesState, remote: Pick<RemoteRuntimesState, "hosts">, ownName: string): ComputerUpdates[] {
  const own = state.computers.get(null);
  const ownApp = own?.software?.app ?? null;
  const here = describe({ computer: null, name: ownName, environment: "desktop", away: null, nora: ownApp ? appNora(ownApp) : { version: null, latest: null, status: "unknown" } }, own, null);
  return [here, ...remote.hosts.map(({ runtime }) => {
    const read = state.computers.get(runtime.runtimeId);
    const progress = state.servers.get(runtime.runtimeId);
    const app = read?.software?.app ?? null;
    const nora = runtime.environment === "server" ? serverNora(runtime, progress, app) : app ? appNora(app) : olderDesktopNora(runtime.version, ownApp?.version ?? null);
    const away = connectionProblem(runtime.connection);
    return describe({ computer: runtime.runtimeId, name: runtime.name, environment: runtime.environment, away, nora }, read,
      progress?.status === "done" ? progress.note : !away && !runtime.offers.software ? "Update Nora there first to manage its providers from here." : null);
  })];
}

export function summarizeUpdates(updates: readonly ComputerUpdates[]): UpdatesSummary {
  return {
    available: updates.reduce((total, entry) => total + entry.available, 0),
    computers: updates.filter((entry) => entry.available > 0).length,
    ready: updates.reduce((total, entry) => total + entry.providerIds.length + (entry.noraReady ? 1 : 0), 0),
    busy: updates.some(({ nora, providers }) => NORA_BUSY.has(nora.status) || providers.some(({ update }) => update.status === "waiting" || update.status === "updating")),
    loading: updates.some((entry) => entry.loading)
  };
}

export const countOf = (amount: number, one: string): string => `${amount} ${one}${amount === 1 ? "" : "s"}`;

/** The page's headline. */
export function describeUpdates({ available, computers, busy, loading }: UpdatesSummary): string {
  if (busy) return available ? `Updating. ${countOf(available, "update")} not started.` : "Updating…";
  if (available) return `${countOf(available, "update")} available on ${countOf(computers, "device")}.`;
  return loading ? "Checking for updates…" : "No updates found.";
}
