import type { AddServer } from "./addServer.types";
import type { BotLimits } from "./botLimits.types";
import type { DirectoryClient } from "./directoryClient.types";
import type { PushRegistration } from "./pushNotifications.types";
import type { TokenProvider } from "@shared/types/remote-access/client/http.types";
import type { DraftStore } from "./drafts.types";
import type { CommandFactoryDeps, PendingCommandStore } from "./pendingCommand.types";
import type { RuntimeReachability } from "@shared/types/remote-access/client/reachability.types";
import type { RuntimeSessionRegistry } from "@shared/types/remote-access/client/runtimeSession.types";

/** Signed-in services shared by every screen; rebuilt when the Clerk user changes. */
export interface RemoteAccessServices {
  userId: string;
  getToken: TokenProvider;
  directory: DirectoryClient;
  sessions: RuntimeSessionRegistry;
  pendingCommands: PendingCommandStore;
  drafts: DraftStore;
  commandDeps: CommandFactoryDeps;
  probe(hostname: string): Promise<RuntimeReachability>;
  recordConnected(installationId: string, at: Date): void;
  addServer: AddServer;
  botLimits: BotLimits;
  /** This phone's push registration; null in demo mode, which must never register. */
  push: PushRegistration | null;
  /** Unregisters this phone from push, then forgets this account's device data (cached runtimes, unsent commands, drafts) and closes connections before sign-out. */
  forgetDeviceData(): Promise<void>;
}
