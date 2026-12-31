import { isNewerVersion } from "@shared/semanticVersion";
import type { AppUpdates, SoftwareUpdates, SoftwareUpdatesDeps, UpdatableProvider, UpdateMethod } from "@main/types/software-updates/service.types";
import type { ProviderSoftware, ProviderUpdateState, Software } from "@shared/types/software-updates/software.types";

/** How long a check answers for; the releases asked about come out daily at most. */
const CHECK_MAX_AGE_MS = 30 * 60_000;

interface KnownProvider {
  provider: UpdatableProvider;
  executablePath: string;
  version: string | null;
  latest: string | null;
  method: UpdateMethod;
}
type Activity = Extract<ProviderUpdateState, { status: "waiting" | "updating" | "failed" }>;

const underWay = (activity: Activity | undefined): boolean => activity !== undefined && activity.status !== "failed";

/** Whether there is something newer, and otherwise who would know. */
function settledState({ version, latest, method }: KnownProvider): ProviderUpdateState {
  if (method.kind === "with-nora") return { status: "with-nora" };
  const outdated = version !== null && latest !== null && isNewerVersion(version, latest);
  if (version !== null && latest !== null && !outdated) return { status: "current" };
  if (method.kind === "manual") return { status: "manual", reason: method.reason };
  return { status: outdated ? "available" : "unknown" };
}

/** What this computer runs and how current it is, for its own window and the account's other devices. */
export function createSoftwareUpdates(deps: SoftwareUpdatesDeps): SoftwareUpdates {
  let known = new Map<string, KnownProvider>();
  let checkedAt: number | null = null;
  let checking: Promise<void> | null = null;
  let app: AppUpdates | null = null;
  const activities = new Map<string, Activity>();
  // One at a time: installers that share a folder must not run together.
  let queue: Promise<void> = Promise.resolve();

  const inspect = async (provider: UpdatableProvider, executablePath: string): Promise<KnownProvider> => {
    const [version, latest, method] = await Promise.all([deps.readInstalledVersion(executablePath),
      deps.fetchLatestVersion(provider), deps.method(provider, executablePath)]);
    return { provider, executablePath, version, latest, method };
  };
  const check = async (force: boolean): Promise<void> => {
    const [detections] = await Promise.all([deps.detect(force), force ? app?.check() : undefined]);
    const found = await Promise.all(detections.map(async ({ id, detected, detectedPath }) => {
      const provider = deps.definitions.find((entry) => entry.id === id);
      return provider && detected && detectedPath ? inspect(provider, detectedPath) : null;
    }));
    known = new Map(found.filter((entry) => entry !== null).map((entry) => [entry.provider.id, entry]));
    if (force) for (const [id, activity] of [...activities]) if (!underWay(activity)) activities.delete(id);
    checkedAt = deps.now();
    await deps.onFound([...known.keys()]).catch((error: unknown) => console.warn("[software-updates] new providers not offered", error));
  };
  const ensureChecked = async (force: boolean): Promise<void> => {
    if (!checking && !force && checkedAt !== null && deps.now() - checkedAt < CHECK_MAX_AGE_MS) return;
    checking ??= check(force).finally(() => { checking = null; });
    await checking;
  };

  const announce = (): Promise<unknown> => deps.onUpdated().catch((error: unknown) => console.warn("[software-updates] providers not refreshed", error));
  const fail = (id: string, error: unknown, fallback: string): void => {
    activities.set(id, { status: "failed", message: error instanceof Error && error.message ? error.message.slice(0, 500) : fallback });
  };
  const install = async (provider: UpdatableProvider): Promise<void> => {
    activities.set(provider.id, { status: "updating" });
    try {
      await deps.install(provider.id);
      const path = (await deps.detect(true)).find(({ id, detected }) => id === provider.id && detected)?.detectedPath;
      if (!path) throw new Error("It was downloaded, but could not be found afterwards.");
      known.set(provider.id, await inspect(provider, path));
      activities.delete(provider.id);
    } catch (error) {
      console.error(`[software-updates] ${provider.id} was not installed`, error);
      fail(provider.id, error, "It could not be installed.");
      return;
    }
    await announce();
  };
  const update = async (id: string): Promise<void> => {
    const before = known.get(id);
    if (before?.method.kind !== "command") { activities.delete(id); return; }
    activities.set(id, { status: "updating" });
    try {
      await deps.run(before.method.command);
      const after = await inspect(before.provider, before.executablePath);
      known.set(id, after);
      if (settledState(after).status === "available") throw new Error(`Its updater finished, but it is still ${after.version}.`);
      activities.delete(id);
    } catch (error) {
      fail(id, error, "It could not be updated.");
      return;
    }
    await announce();
  };
  const installable = (): UpdatableProvider[] => deps.definitions.filter(({ id }) => !known.has(id) && deps.canInstall(id));
  const read = async (): Promise<Software> => ({
    checkedAt: new Date(checkedAt ?? deps.now()).toISOString(),
    providers: [
      ...[...known.values()].map((entry): ProviderSoftware => ({ id: entry.provider.id, label: entry.provider.label, installed: true, version: entry.version, latest: entry.latest,
        update: activities.get(entry.provider.id) ?? settledState(entry) })),
      ...installable().map(({ id, label }): ProviderSoftware => ({ id, label, installed: false, version: null, latest: null, update: activities.get(id) ?? { status: "not-installed" } }))
    ],
    app: app ? await app.read() : null
  });

  return {
    attachApp(next) { app = next; },
    async handle(request) {
      await ensureChecked(request.kind === "read" && request.recheck);
      if (request.kind === "update-app") {
        if (!app) throw new Error("Nora is updated on this server from a desktop.");
        if ((await app.read()).status === "available") app.download();
      }
      if (request.kind === "update-providers") {
        for (const id of new Set(request.providerIds)) {
          if (known.get(id)?.method.kind !== "command" || underWay(activities.get(id))) continue;
          activities.set(id, { status: "waiting" });
          queue = queue.then(() => update(id));
        }
      }
      if (request.kind === "install-provider") {
        const provider = installable().find(({ id }) => id === request.providerId);
        if (provider && !underWay(activities.get(provider.id))) {
          activities.set(provider.id, { status: "waiting" });
          queue = queue.then(() => install(provider));
        }
      }
      return read();
    }
  };
}
