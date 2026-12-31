import type { ReactNode } from "react";
import type { RemoteRuntime, SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";
import type { AppSoftware, ProviderSoftware, Software } from "@shared/types/software-updates/software.types";
import type { SoftwareBridge } from "@shared/ipc/types/softwareGateway.types";
import type { RemoteRuntimesStore } from "./remoteRuntimes.types";

/** A computer on the account; null is this one. */
export type ComputerKey = string | null;

export interface ComputerSoftware {
  /** As last read; kept while it is read again or away. */
  software: Software | null;
  loading: boolean;
  error: string | null;
}
/** Nora being updated on a server from this window. Servers take turns, each once its providers are done. */
export type ServerNoraUpdate =
  | { status: "waiting" | "updating" }
  | { status: "failed"; message: string }
  /** `note` is something the user should still do on the server. */
  | { status: "done"; note: string };

export interface SoftwareUpdatesState {
  computers: ReadonlyMap<ComputerKey, ComputerSoftware>;
  servers: ReadonlyMap<string, ServerNoraUpdate>;
}
export interface SoftwareUpdatesStoreDeps {
  client: SoftwareBridge;
  remote: Pick<RemoteRuntimesStore, "snapshot" | "subscribe" | "setUpServer" | "reload">;
  /** Runs work later and returns how to cancel it. */
  schedule(work: () => void, delayMs: number): () => void;
}
export interface SoftwareUpdatesStore {
  snapshot(): SoftwareUpdatesState;
  subscribe(listener: () => void): () => void;
  /** Reads every computer that answers, and each other one when it comes online. */
  start(): () => void;
  /** Looks for new releases on every computer now. */
  recheck(): void;
  installProvider(computer: ComputerKey, providerId: string): void;
  updateProviders(computer: ComputerKey, providerIds: readonly string[]): void;
  /** Downloads Nora on a desktop. */
  updateApp(computer: ComputerKey): void;
  updateServer(runtimeId: string, target: SshServerTarget): void;
  /** Stops the server update under way, up to when it switches to the new version. */
  cancelServer(runtimeId: string): void;
  /** Applies everything that can be applied without asking anything. */
  updateAll(updates: readonly ComputerUpdates[]): void;
}

/** Nora itself on one computer, and what can be done about it from here. */
export type NoraSoftware = { version: string | null; latest: string | null } & (
  | { status: Exclude<AppSoftware["status"], "manual"> }
  | { status: "manual"; releaseUrl: string | null }
  | { status: "server-available"; target: SshServerTarget | null }
  | { status: "waiting" | "updating" }
  | { status: "failed"; message: string; target: SshServerTarget | null }
);
/** One computer's versions, and which of them can be updated from here. */
export interface ComputerUpdates {
  computer: ComputerKey;
  name: string;
  environment: RemoteRuntime["environment"];
  /** Why there is nothing newer to say about it; null while it is answering. */
  away: string | null;
  /** When it last looked for releases. */
  checkedAt: string | null;
  loading: boolean;
  /** Something to say about the computer as a whole. */
  notice: string | null;
  nora: NoraSoftware;
  providers: readonly ProviderSoftware[];
  /** Providers with a newer release that can be installed from here. */
  providerIds: readonly string[];
  /** Nora can be updated without asking for anything. */
  noraReady: boolean;
  /** How many updates there are, counting ones that need something from the user first. */
  available: number;
}
export interface UpdatesSummary { available: number; computers: number; ready: number; busy: boolean; loading: boolean }

/** `update` and `error` want the user; `busy` is worth following. */
export interface DeviceStatus { tone: "normal" | "update" | "busy" | "error"; text: string }

export interface ComputerUpdatesCardProps { updates: ComputerUpdates }
export interface UpdateRowProps {
  icon: ReactNode;
  name: string;
  /** The version, or what to say in its place. */
  version: string;
  /** Shown as where the version goes to. */
  next: string | null;
  text: string | null;
  tone?: "normal" | "error" | "busy";
  action?: ReactNode;
  children?: ReactNode;
}
export interface ProviderSoftwareRowProps { updates: Pick<ComputerUpdates, "computer" | "name" | "away">; provider: ProviderSoftware }
/** `onInstall` is told when an installation is started from here. */
export interface AgentInstallListProps { runtime: Pick<RemoteRuntime, "runtimeId" | "name">; onInstall?(): void }
export interface RemoteAgentSetupProps { runtime: Pick<RemoteRuntime, "runtimeId" | "name" | "offers">; purpose: string }
export interface NoraSoftwareRowProps { updates: ComputerUpdates }
export interface ServerAddressFormProps { name: string; target: SshServerTarget | null; onSubmit(target: SshServerTarget): void; onClose(): void }
