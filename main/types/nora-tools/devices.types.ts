import type { RemoteEndpoint } from "@main/types/remote-runtimes/endpoint.types";
import type { RemoteRuntime, RemoteRuntimesView } from "@shared/types/remote-access/remoteRuntimes.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { NoraProviderModels, NoraThreadInfo, NoraThreadQuery, NoraThreadTranscript, NoraToolContext, NoraWorkerReport, NoraWorkerStart, NoraWorkspaceInfo, StartWorkerToolInput } from "./noraTools.types";

export type DeviceEndpoint = Pick<RemoteEndpoint, "boot" | "execute" | "read" | "watch">;
/** The account's other computers, as the tools reach them. A server has none: it holds no Nora sign-in. */
export interface NoraDevicePort {
  /** This computer's own name. */
  name: string;
  view(): RemoteRuntimesView;
  endpoint(runtimeId: string): DeviceEndpoint | null;
}

/** A thread started on another computer. That computer does not know what started it, so this one keeps the link. */
export interface DeviceThreadLink {
  conversationId: string;
  runtimeId: string;
  title: string;
  /** The thread that started it, and the bot that thread ran as. */
  ownerId: string;
  ownerBotId: string | null;
  access: "read" | "write";
}
export interface DeviceThreadLinks {
  list(): readonly DeviceThreadLink[];
  add(link: DeviceThreadLink): void;
}

export interface NoraDeviceInfo {
  /** Null for this computer. */
  id: string | null;
  name: string;
  environment: RemoteRuntime["environment"] | null;
  /** Why it cannot be used now; null while it can. */
  problem: string | null;
  workspaces: readonly string[];
  providers: readonly string[];
  bots: readonly string[];
}
export interface ReachedDevice { runtime: RemoteRuntime; endpoint: DeviceEndpoint; boot: NativeBoot; }

export interface NoraDeviceOperations {
  list(context: NoraToolContext): Promise<{ devices: NoraDeviceInfo[]; note: string | null }>;
  workspaces(device: string, context: NoraToolContext): Promise<NoraWorkspaceInfo[]>;
  models(device: string, context: NoraToolContext): Promise<NoraProviderModels[]>;
  threads(device: string, query: NoraThreadQuery, context: NoraToolContext): Promise<NoraThreadInfo[]>;
  readThread(device: string, conversationId: string, limit: number, context: NoraToolContext): Promise<NoraThreadTranscript>;
}

/** Workers on other computers, for the worker tools. Callers have already checked what the parent thread may start. */
export interface DeviceWorkers {
  start(device: string, input: StartWorkerToolInput, access: "read" | "write", context: NoraToolContext): Promise<NoraWorkerStart>;
  /** The caller's own worker with this id, or null when it is not one on another computer. */
  find(id: string, caller: Conversation): DeviceThreadLink | null;
  startedBy(caller: Conversation): readonly DeviceThreadLink[];
  busyCount(caller: Conversation): Promise<number>;
  message(link: DeviceThreadLink, prompt: string): Promise<void>;
  /** Resolves once the worker stops being busy or its computer cannot be reached. */
  settle(link: DeviceThreadLink, signal: AbortSignal, timeoutMs: number): Promise<void>;
  report(link: DeviceThreadLink): Promise<NoraWorkerReport>;
}
