import type { AgentDefinition, ProviderReleases } from "@main/types/internal.types";
import type { AgentDetectionInfo } from "@shared/appTypes";
import type { PersonalizationService } from "@main/personalization/service";
import type { PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { AppSoftware, Software, SoftwareRequest } from "@shared/types/software-updates/software.types";

/** Resolves a version string, or `null` when it cannot be determined (offline, timeout, unparseable output). */
export type ResolveVersion = (subject: string) => Promise<string | null>;
export type ResolvePublishedVersion = (releases: ProviderReleases) => Promise<string | null>;
/** Null when the page does not answer properly. `address` is where it ended up after redirects. */
export type ReadPage = (url: string, signal: AbortSignal) => Promise<{ address: string; text(): Promise<string>; close(): Promise<void> } | null>;
export type FetchJson = (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export type UpdatableProvider = Pick<AgentDefinition, "id" | "label" | "npmPackage" | "selfUpdate" | "releases" | "installer">;

export interface UpdateCommand {
  executable: string;
  args: readonly string[];
  /** Searched before the usual path, so an installer uses the Node it belongs to. */
  binDirectory: string | null;
}
/** How a provider is brought up to date, which follows from how it was installed. */
export type UpdateMethod =
  | { kind: "command"; command: UpdateCommand }
  | { kind: "with-nora" }
  | { kind: "manual"; reason: string };

export interface UpdateMethodHost {
  platform: NodeJS.Platform;
  realPath(path: string): Promise<string>;
  exists(path: string): Promise<boolean>;
  canWrite(path: string): Promise<boolean>;
  /** Whether Nora downloaded this executable itself. */
  isManaged(path: string): boolean;
}

/** The app's own updater, on computers whose Nora updates itself. */
export interface AppUpdates {
  read(): Promise<AppSoftware>;
  check(): Promise<void>;
  download(): void;
}

/** A provider Nora can download itself. */
export type InstallableProvider = Extract<PersonalizationRequest, { kind: "install-provider" }>["provider"];
/** The running runtime, as far as which providers it offers goes. */
export type RuntimeProviders = Pick<PersonalizationService, "state" | "request">;
export interface LocalSoftwareUpdatesOptions extends Pick<SoftwareUpdatesDeps, "onUpdated"> {
  /** Null until the runtime has started. */
  runtime(): RuntimeProviders | null;
}

export interface SoftwareUpdatesDeps {
  definitions: readonly UpdatableProvider[];
  detect(force: boolean): Promise<readonly AgentDetectionInfo[]>;
  readInstalledVersion: ResolveVersion;
  /** The newest published version; null when it is not known. */
  fetchLatestVersion(provider: UpdatableProvider): Promise<string | null>;
  method(provider: UpdatableProvider, executablePath: string): Promise<UpdateMethod>;
  /** Resolves once the command has succeeded; rejects with what it said otherwise. */
  run(command: UpdateCommand): Promise<void>;
  /** Whether Nora can download this provider here by itself. */
  canInstall(id: string): boolean;
  install(id: string): Promise<unknown>;
  /** Called after a provider was installed or updated. */
  onUpdated(): Promise<unknown>;
  /** Called after each check with the providers found, which may have been installed by hand since Nora started. */
  onFound(ids: readonly string[]): Promise<unknown>;
  now(): number;
}
export interface SoftwareUpdates {
  /** Supplies Nora's own updater; without one it is updated some other way. */
  attachApp(app: AppUpdates): void;
  handle(request: SoftwareRequest): Promise<Software>;
}
