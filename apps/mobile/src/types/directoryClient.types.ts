import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { PushDeviceEntry, RegisterPushDeviceRequest } from "@shared/types/remote-access/push.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { ServerSetupState, StartedServerSetup } from "@shared/types/remote-access/serverSetup.types";
import type { FetchLike, TokenProvider } from "@shared/types/remote-access/client/http.types";

export interface DirectoryClientConfig {
  baseUrl: string;
  getToken: TokenProvider;
  fetch: FetchLike;
  timeoutMs: number;
}

/** The control-plane Worker: runtime discovery, housekeeping and phone push registration, never conversation traffic. */
export interface DirectoryClient {
  list(): Promise<RuntimeDirectoryEntry[]>;
  rename(installationId: string, name: string): Promise<RuntimeDirectoryEntry>;
  /** Unlinks the computer from the account; it stops being reachable from the web app until re-enabled. */
  remove(installationId: string): Promise<void>;
  /** Registers or refreshes this phone's Expo push token under the signed-in account. */
  registerPushDevice(request: RegisterPushDeviceRequest): Promise<PushDeviceEntry>;
  /** Stops pushes to this phone; rejects with `not-found` when it was not registered. */
  removePushDevice(deviceId: string): Promise<void>;
  /** What the account may use. */
  plan(): Promise<AccountPlan>;
  /** Starts the account's one trial of bots on servers, or answers with the one already started. */
  startServerBotsTrial(): Promise<AccountPlan>;
  /** Issues a one-time code with which one server can join this account by itself. */
  startServerSetup(role: RoleSelection): Promise<StartedServerSetup>;
  readServerSetup(setupId: string): Promise<ServerSetupState>;
  /** Answers with how the setup ended, which is not always cancelled: it may just have finished. */
  cancelServerSetup(setupId: string): Promise<ServerSetupState>;
}
