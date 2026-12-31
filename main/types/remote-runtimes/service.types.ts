import type { AccountRuntime } from "@main/types/account/runtime.types";
import type { AccountSession } from "@main/types/account/session.types";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import type { RemoteControlPlane } from "@main/types/remote-access/controlPlane.types";
import type { ComputerInbox } from "@shared/types/inbox/computers.types";
import type { InboxCommand } from "@shared/types/inbox/inbox.types";
import type { RemoteInbox } from "@main/types/remote-runtimes/inbox.types";
import type { RemoteEndpoint } from "@main/types/remote-runtimes/endpoint.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { RemoteTerminals } from "./terminals.types";
import type { ServerSetupPorts } from "./serverSetup.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { RemoteTerminalReply, RemoteTerminalUpdate, RemoteWorkbenchReply, RemoteBootReply, RemoteRuntimesReply, RemoteRuntimesView, RemoteWorkspacesReply, RemoteBotsReply, RemoteRoutinesReply, RemoteAgentsReply, RemoteServersReply, ServerSetupOutcome, ServerSetupRequest } from "@shared/types/remote-access/remoteRuntimes.types";
import type { FetchLike, TokenProvider } from "@shared/types/remote-access/client/http.types";
import type { RealtimeSocket, RealtimeSocketHandlers, ScheduleTimer } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeEndpoint, RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** The account's other computers and the live connections to them. */
export interface RemoteRuntimesService {
  view(): RemoteRuntimesView;
  refresh(): Promise<RemoteRuntimesView>;
  /** Changes the name a computer has on the account; rejects with a message for the user. */
  rename(runtimeId: string, name: string): Promise<RemoteRuntimesView>;
  /** Takes an offline computer, or any server, off the account; rejects with a message for the user. */
  remove(runtimeId: string, uninstall: boolean): Promise<RemoteRuntimesView>;
  /** Adds, installs or updates a server over SSH and connects to it; rejects with a message for the user. */
  setUpServer(request: ServerSetupRequest): Promise<ServerSetupOutcome>;
  /** Stops setting up a server, unless its new version is already starting. */
  cancelServerSetup(): void;
  /** A listed computer's threads, or null for one that is unknown or no longer on the account. */
  endpoint(environmentId: string): RemoteEndpoint | null;
  /** The connections to a listed computer's terminals, or null for one that is no longer on the account. */
  terminals(runtimeId: string): RemoteTerminals | null;
  /** The inbox of every listed computer that has been read, as last known for one that is offline. */
  inboxes(): ComputerInbox[];
  /** Changes an item on the computer that owns it; rejects with a message for the user. */
  updateInbox(runtimeId: string, command: InboxCommand): Promise<ComputerInbox[]>;
  /** Called whenever an inbox or the list of computers changes; returns an unsubscribe function. */
  onInboxesChanged(listener: () => void): () => void;
  /** Lists and connects to the other computers now, and keeps the list current. */
  start(): void;
  sessionChanged(): void;
  shutdown(): void;
}

/** This computer's own name on the account, which another device may change. */
export interface RegisteredName {
  /** Null while it is not registered. */
  read(): string | null;
  adopt(name: string): void;
}

export interface RemoteRuntimesOptions {
  session(): AccountSession | null;
  control: Pick<RemoteControlPlane, "list" | "remove" | "rename" | "plan" | "startServerBotsTrial">;
  servers: ServerSetupPorts;
  /** This app's version, which servers are updated to. */
  version: string;
  /** Connections belong to one sign-in; `getToken` answers null once that sign-in is gone. */
  connect(endpoint: RuntimeEndpoint, getToken: TokenProvider): RuntimeSession;
  openSocket: RuntimeSessionOptions["openSocket"];
  token(session: AccountSession): Promise<string>;
  /** This computer's name, to point out others that share it. */
  name: string;
  /** IDs of this computer, which is on the account's list too. */
  ownIds(): string[];
  registeredName: RegisteredName;
  schedule: ScheduleTimer;
  now(): number;
  onChanged(view: RemoteRuntimesView): void;
  onTerminal(update: RemoteTerminalUpdate): void;
}

export interface RuntimeSessionOptions {
  fetch: FetchLike;
  /** How this computer appears in the other one's device list. */
  clientLabel: string | null;
  openSocket(url: string, hostname: string, handlers: RealtimeSocketHandlers): RealtimeSocket;
}

export interface RuntimeConnection { entry: RuntimeDirectoryEntry; session: RuntimeSession; endpoint: RemoteEndpoint; inbox: RemoteInbox; terminals: RemoteTerminals }

export interface DesktopRemoteRuntimesOptions {
  account: Pick<AccountRuntime, "config" | "session" | "sessionToken">;
  name: string;
  /** Where this computer keeps the addresses of the servers it set up. */
  directory: string;
  /** The user's role here, for a server that has none yet. */
  role(): RoleSelection | null;
  ownIds(): string[];
  registeredName: RegisteredName;
  onChanged(view: RemoteRuntimesView): void;
  onTerminal(update: RemoteTerminalUpdate): void;
}

export interface RemoteRuntimesIpcDeps {
  ipc: {
    handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<RemoteRuntimesReply | RemoteBootReply | RemoteWorkspacesReply | RemoteBotsReply | RemoteRoutinesReply | RemoteAgentsReply | RemoteServersReply | RemoteWorkbenchReply | RemoteTerminalReply>): void;
    removeHandler(channel: string): void;
  };
  service: RemoteRuntimesService;
  isAllowedSender(event: ConversationInvocation): boolean;
}
