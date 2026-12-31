import type { ComputerUpdates, DeviceStatus, NoraSoftware } from "@/components/app/types/softwareUpdates.types";
import type { ProviderUpdateState } from "@shared/types/software-updates/software.types";
import { countOf } from "./computers";

/** How many names are worth listing before a count says it better. */
const NAMES_SHOWN = 2;
const WORKING: ReadonlySet<NoraSoftware["status"] | ProviderUpdateState["status"]> = new Set(["waiting", "updating", "downloading"]);
const VERIFIED: ReadonlySet<NoraSoftware["status"] | ProviderUpdateState["status"]> = new Set(["current", "with-nora"]);

const listed = (names: readonly string[]): string => names.length <= NAMES_SHOWN ? names.join(" and ") : countOf(names.length, "item");

/** One line saying how a device is doing, which has to be enough while its card is closed. */
export function describeDevice({ away, loading, notice, nora, providers, available }: ComputerUpdates): DeviceStatus {
  // What a device that is away last said about its providers is out of date, but Nora may be being updated there from here.
  const reached = away ? [] : providers;
  const matching = (matches: (status: NoraSoftware["status"] | ProviderUpdateState["status"]) => boolean): string[] =>
    [...(matches(nora.status) ? ["Nora"] : []), ...reached.filter(({ update }) => matches(update.status)).map(({ label }) => label)];
  const busy = matching((status) => WORKING.has(status));
  if (busy.length) {
    const installing = !WORKING.has(nora.status) && reached.every(({ installed, update }) => !installed || !WORKING.has(update.status));
    return { tone: "busy", text: `${installing ? "Installing" : "Updating"} ${listed(busy)}…` };
  }
  const failed = matching((status) => status === "failed");
  if (failed.length) return { tone: "error", text: `${listed(failed)} failed to ${reached.some(({ installed, update }) => !installed && update.status === "failed") ? "install" : "update"}` };
  if (available) return { tone: "update", text: `${away ? `${away} · ` : ""}${countOf(available, "update")} available` };
  if (away) return { tone: "normal", text: nora.version ? `${away} · Nora ${nora.version}` : away };
  if (nora.status === "ready") return { tone: "update", text: "Nora is ready to install" };
  if (loading) return { tone: "normal", text: "Checking…" };
  if (notice) return { tone: "normal", text: notice };
  const installed = providers.filter((provider) => provider.installed);
  if (providers.length && !installed.length) return { tone: "normal", text: "No providers installed" };
  // Only what was really compared with a release is called up to date.
  const verified = VERIFIED.has(nora.status) && installed.every(({ update }) => VERIFIED.has(update.status));
  return { tone: "normal", text: [verified ? "Up to date" : "No updates found", nora.version && `Nora ${nora.version}`, installed.length > 0 && countOf(installed.length, "provider")].filter(Boolean).join(" · ") };
}

/** Whether a card has anything to open: a device that never answered has only its name. */
export const hasSoftware = ({ away, nora, providers }: ComputerUpdates): boolean =>
  providers.length > 0 || (!away && nora.version !== null) || WORKING.has(nora.status) || nora.status === "failed" || nora.status === "server-available";

/** The oldest answer counts, so the page never claims to be fresher than it is. */
export function oldestCheck(updates: readonly ComputerUpdates[]): number | null {
  const checks = updates.flatMap(({ away, checkedAt }) => away || !checkedAt ? [] : [Date.parse(checkedAt)]);
  return checks.length ? Math.min(...checks) : null;
}
