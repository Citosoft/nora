import { runtimeDirectoryEntrySchema } from "@shared/remote-access/directory";
import type { RemoteAccessServices } from "@/types/remoteAccess.types";
import type { PreferencesStore } from "@/types/preferences.types";
import type { KeyValueStorage } from "@/types/storage.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import { createDraftStore } from "@/drafts/draftStore";
import { createPendingCommandStore } from "@/commands/pendingCommandStore";
import { createRuntimeSession } from "@shared/remote-access/client/runtimeSession";
import { createRuntimeSessionRegistry } from "@shared/remote-access/client/runtimeSessionRegistry";
import { RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import type { DemoConnection } from "@/types/demo.types";
import { offlineReason } from "@shared/remote-access/client/probeRuntime";
import { createRealtimeConnection } from "@shared/remote-access/client/realtimeConnection";
import { scheduleTimer } from "@shared/remote-access/client/webSocketFactory";
import { connectDemoClient, createDemoSocketFactory } from "./transport";
import { createDemoRuntime } from "./runtime";
import { demoRuntimeId } from "./seed";

/** Separate composition root: no HTTP, WebSocket, Clerk token or persistent account storage is reachable here. */
export function createDemoServices(storage: KeyValueStorage, preferences: PreferencesStore, createId: () => string, connection: DemoConnection): RemoteAccessServices {
  const runtime = createDemoRuntime();
  const client = connectDemoClient(runtime.client, connection);
  const createSocket = createDemoSocketFactory(runtime, connection);
  let runtimes: RuntimeDirectoryEntry[] = [{ installationId: demoRuntimeId, name: "Demo Mac", environment: "desktop", hostname: "nora-demo.invalid", tunnelId: "demo-only", registeredAt: new Date().toISOString() }];
  const pendingCommands = createPendingCommandStore(storage);
  const drafts = createDraftStore(storage);
  const sessions = createRuntimeSessionRegistry(endpoint => {
    if (endpoint.installationId !== demoRuntimeId || endpoint.hostname !== "nora-demo.invalid") throw new Error("Demo mode only supports its simulated computer.");
    return createRuntimeSession({ schedule: scheduleTimer, runtimeId: endpoint.installationId, hostname: endpoint.hostname, client, now: () => new Date(), onConnected: () => undefined,
      createConnection: (deps, listener) => createRealtimeConnection({ ...deps, createSocket, schedule: scheduleTimer, now: Date.now, random: Math.random }, listener) });
  });
  return { userId: "nora-demo", getToken: async () => null,
    directory: { list: async () => runtimeDirectoryEntrySchema.array().parse(runtimes), rename: async (id, name) => {
      const entry = runtimes.find(r => r.installationId === id);
      if (!entry) throw new RemoteRequestError("directory", { kind: "api", status: 404, code: "not-found", message: "Demo computer not found." });
      const updated = { ...entry, name }; runtimes = runtimes.map(r => r.installationId === id ? updated : r); return updated;
    }, remove: async id => { runtimes = runtimes.filter(r => r.installationId !== id); },
    registerPushDevice: async () => { throw new Error("Demo mode never registers for notifications."); },
    removePushDevice: async () => undefined },
    sessions: { get: endpoint => sessions.get(endpoint), resumeAll: () => sessions.resumeAll(), disposeAll() { sessions.disposeAll(); runtime.dispose(); } },
    pendingCommands, drafts, commandDeps: { createId, now: () => new Date() },
    async probe() {
      const checkedAt = (): string => new Date().toISOString();
      try { await connection.request(); }
      catch (error) { return { status: "offline", reason: offlineReason(error), checkedAt: checkedAt() }; }
      return { status: "online", apiVersion: 1, compatible: true, checkedAt: checkedAt() };
    }, recordConnected: () => undefined, push: null,
    async forgetDeviceData() { sessions.disposeAll(); runtime.dispose(); await pendingCommands.clear(); await drafts.clear(); await preferences.update(current => ({ ...current, cachedRuntimes: null, lastConnected: {}, defaultRuntimeId: null, lastRuntimeId: null, lastProjectIds: {} })); }
  };
}
