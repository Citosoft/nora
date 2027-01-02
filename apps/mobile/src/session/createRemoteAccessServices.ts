import type { FetchLike, TokenProvider } from "@shared/types/remote-access/client/http.types";
import type { PreferencesStore } from "@/types/preferences.types";
import type { RemoteAccessServices } from "@/types/remoteAccess.types";
import type { KeyValueStorage } from "@/types/storage.types";
import type { PushNotificationsPlatform } from "@/types/pushNotifications.types";
import { createPushDeviceStore } from "@/push/pushDeviceStore";
import { createPushRegistration } from "@/push/pushRegistration";
import { createDirectoryClient } from "@/api/directory/directoryClient";
import { createRuntimeClient } from "@shared/remote-access/client/runtimeClient";
import { createPendingCommandStore } from "@/commands/pendingCommandStore";
import { createDraftStore } from "@/drafts/draftStore";
import { REQUEST_TIMEOUTS } from "@shared/remote-access/client/timeouts";
import { probeRuntime } from "@shared/remote-access/client/probeRuntime";
import { createRealtimeConnection } from "@shared/remote-access/client/realtimeConnection";
import { createWebSocket, scheduleTimer } from "@shared/remote-access/client/webSocketFactory";
import { createRuntimeSession } from "@shared/remote-access/client/runtimeSession";
import { createRuntimeSessionRegistry } from "@shared/remote-access/client/runtimeSessionRegistry";
import { createBotLimits } from "@/plan/botLimits";
import { subscribeToBotChanges } from "@/state/botSettingsChanges";
import { createAddServer } from "@/server-setup/addServer";
import type { SshClient } from "@/types/ssh.types";
import { describeThisDevice } from "@/platform/clientLabel";

export interface RemoteAccessServicesDeps {
  userId: string;
  getToken: TokenProvider;
  controlPlaneUrl: string;
  serverReleasesUrl: string;
  ssh: SshClient | null;
  storage: KeyValueStorage;
  preferences: PreferencesStore;
  createId: () => string;
  pushNotifications: PushNotificationsPlatform;
}

/** Composition root for the signed-in app: every client, store and session is wired here and nowhere else. */
export function createRemoteAccessServices(deps: RemoteAccessServicesDeps): RemoteAccessServices {
  const fetchImpl: FetchLike = (input, init) => globalThis.fetch(input, init);
  const clientLabel = describeThisDevice();
  const now = () => new Date();
  const recordConnected = (installationId: string, at: Date): void => {
    void deps.preferences.update((current) => ({ ...current, lastConnected: { ...current.lastConnected, [installationId]: at.toISOString() } }));
  };
  const pendingCommands = createPendingCommandStore(deps.storage);
  void pendingCommands.load();
  const drafts = createDraftStore(deps.storage);
  void drafts.load();
  const directory = createDirectoryClient({ baseUrl: deps.controlPlaneUrl, getToken: deps.getToken, fetch: fetchImpl, timeoutMs: REQUEST_TIMEOUTS.directoryMs });
  const botLimits = createBotLimits({ access: directory, onBotsChanged: subscribeToBotChanges });
  const sessions = createRuntimeSessionRegistry((endpoint) => botLimits.follow(createRuntimeSession({ schedule: scheduleTimer,
    runtimeId: endpoint.installationId,
    hostname: endpoint.hostname,
    client: createRuntimeClient({ hostname: endpoint.hostname, getToken: deps.getToken, fetch: fetchImpl,
      timeoutMs: REQUEST_TIMEOUTS.runtimeMs, commandTimeoutMs: REQUEST_TIMEOUTS.commandMs, clientLabel }),
    createConnection: (connectionDeps, listener) => createRealtimeConnection({
      ...connectionDeps, createSocket: createWebSocket, schedule: scheduleTimer, now: () => Date.now(), random: Math.random
    }, listener),
    onConnected: (at) => recordConnected(endpoint.installationId, at),
    now
  })));

  const push = createPushRegistration({ userId: deps.userId, platform: deps.pushNotifications, directory,
    store: createPushDeviceStore({ storage: deps.storage, createId: deps.createId }) });

  const addServer = createAddServer({ ssh: deps.ssh, directory, userId: deps.userId, serviceUrl: deps.controlPlaneUrl, releasesUrl: deps.serverReleasesUrl,
    wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)) });

  return {
    userId: deps.userId,
    getToken: deps.getToken,
    directory,
    sessions,
    pendingCommands,
    drafts,
    commandDeps: { createId: deps.createId, now },
    probe: (hostname) => probeRuntime({ hostname, getToken: deps.getToken, fetch: fetchImpl, timeoutMs: REQUEST_TIMEOUTS.probeMs, now }),
    recordConnected,
    addServer,
    botLimits,
    push,
    async forgetDeviceData() {
      // While the session token still works, so this account's computers stop notifying this phone.
      await push.unregister();
      addServer.reset();
      sessions.disposeAll();
      await pendingCommands.clear();
      await drafts.clear();
      await deps.preferences.update((current) => ({ ...current, cachedRuntimes: null, lastConnected: {}, defaultRuntimeId: null, lastRuntimeId: null, lastProjectIds: {} }));
    }
  };
}
