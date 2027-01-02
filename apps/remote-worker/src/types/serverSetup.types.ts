import type { RedeemServerSetupRequest, ReportServerSetupRequest, ServerSetupReport, ServerSetupState, ServerSetupStep,
  StartedServerSetup } from "@shared/types/remote-access/serverSetup.types";
import type { ServerLink } from "@shared/types/remote-access/serverLink.types";
import type { Clock, ProvisioningService, RandomSource } from "./provisioning.types";
import type { TunnelMaintenanceProvider } from "./cloudflare.types";

type Role = ServerLink["role"];

/** What one setup remembers. The code itself is never stored. */
export interface SetupRecord {
  readonly ownerId: string;
  readonly codeHash: string;
  readonly role: Role;
  readonly expiresAt: number;
  readonly progress:
    | { readonly status: "installing"; readonly step: ServerSetupStep | null }
    /** Used by this server, which is being registered or has yet to confirm. */
    | { readonly status: "linking"; readonly installationId: string; readonly name: string; readonly claimedAt: number }
    | { readonly status: "linked"; readonly installationId: string; readonly name: string }
    | { readonly status: "failed"; readonly message: string }
    | { readonly status: "cancelled" };
}

/** One setup's own storage. Synchronous, so nothing else can happen between reading a record and replacing it. */
export interface SetupStorage {
  read(): SetupRecord | null;
  write(record: SetupRecord): void;
}

export interface NewSetup {
  readonly ownerId: string;
  readonly codeHash: string;
  readonly role: Role;
}

/** A registration that no longer belongs to a working setup, for the caller to remove. */
export interface AbandonedServer {
  readonly ownerId: string;
  readonly installationId: string;
}

/** What to do when a setup's alarm goes off. */
export type SetupCheck = { readonly kind: "forget" } | { readonly kind: "wait"; readonly until: number }
  | ({ readonly kind: "unconfirmed"; readonly claimedAt: number } & AbandonedServer);

/** One setup's rules, run where its storage lives. */
export interface SetupCore {
  start(setup: NewSetup): { readonly expiresAt: number };
  /** Null for anyone but its owner. */
  view(ownerId: string): ServerSetupState | null;
  cancel(ownerId: string): { readonly abandoned: AbandonedServer | null } | null;
  /** Null when the code is wrong, used by another server, or over. */
  claim(codeHash: string, server: { readonly installationId: string; readonly name: string }): { readonly ownerId: string; readonly role: Role } | null;
  /** Whether a server that was just registered is still wanted. */
  isClaimedBy(installationId: string): boolean;
  /** Null when the code is wrong or the setup is over. */
  report(codeHash: string, report: ServerSetupReport): { readonly abandoned: AbandonedServer | null } | null;
  check(): SetupCheck;
  /** `failure` is null when the server turned out to have joined. */
  settle(installationId: string, failure: string | null): void;
}

type Remote<T> = { readonly [Key in keyof T]: T[Key] extends (...args: infer Args) => infer Result ? (...args: Args) => Promise<Result> : never };
/** A setup reached from elsewhere. */
export type SetupHandle = Remote<Omit<SetupCore, "check" | "settle">>;

export interface SetupDirectory {
  open(setupId: string): SetupHandle;
}

export interface ServerSetupServiceDeps {
  readonly setups: SetupDirectory;
  readonly provisioning: ProvisioningService;
  readonly random: RandomSource;
  /** Account issuer whose keys verify the owner's devices, as the server must be told. */
  readonly issuer: string;
  maxRuntimes(userId: string): Promise<number>;
}

export interface ServerSetupService {
  start(userId: string, role: Role): Promise<StartedServerSetup>;
  read(userId: string, setupId: string): Promise<ServerSetupState>;
  cancel(userId: string, setupId: string): Promise<ServerSetupState>;
  redeem(request: RedeemServerSetupRequest): Promise<ServerLink>;
  report(request: ReportServerSetupRequest): Promise<void>;
}

export interface SetupAlarmDeps {
  readonly core: SetupCore;
  readonly provisioning: Pick<ProvisioningService, "list" | "remove">;
  readonly tunnels: Pick<TunnelMaintenanceProvider, "inspect">;
}

export interface SetupCoreDeps {
  readonly storage: SetupStorage;
  readonly clock: Clock;
}
