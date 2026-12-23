import type { AccountSession } from "@main/types/account/session.types";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { OrgAction, OrgActionKind, OrgActionResult } from "@shared/types/org-server/actions.types";
import type { OrganizationEvent, OrganizationView, OrgRef } from "@shared/types/org-server/gateway.types";
import type { OrgServerClient, OrgServerFailure, ServerTokenCache } from "@shared/types/org-server/client.types";
import type { OrgEventStream, OrgEventStreamOptions } from "./orgServer.types";

/** A self-hosted server the user added; Nora Cloud is always present and never stored. */
export interface StoredOrgServer {
  origin: string;
  name: string;
}

export interface OrgServerState {
  version: 1;
  servers: StoredOrgServer[];
  /** The user's chosen active org; null until they choose one. */
  activeOrg: OrgRef | null;
}

export interface OrganizationServiceOptions {
  store: JsonFileStore<OrgServerState>;
  /** Built-in Nora Cloud server endpoint; defaults to production Nora Cloud when omitted. */
  cloudServer?: StoredOrgServer;
  session(): AccountSession | null;
  tokens: ServerTokenCache;
  client(origin: string): OrgServerClient;
  /** Starts the live events stream for one org; the service supplies the callbacks. */
  stream(origin: string, orgId: string, callbacks: Pick<OrgEventStreamOptions, "onEvent" | "onEnded">): OrgEventStream;
  onChanged(view: OrganizationView): void;
  onEvent(event: OrganizationEvent): void;
  onError?(error: unknown): void;
}

/** `value` is the action's validated server response. */
export type OrganizationRunResult = { ok: true; value: OrgActionResult<OrgActionKind> } | ({ ok: false } & OrgServerFailure);

export interface OrganizationService {
  start(): Promise<void>;
  view(): OrganizationView;
  refresh(): Promise<OrganizationView>;
  addServer(address: string): Promise<OrganizationView>;
  removeServer(origin: string): Promise<OrganizationView>;
  /** Opens an invite link as the pending invite; returns false when the text is not an invite link. */
  openInvite(link: string): boolean;
  dismissInvite(): OrganizationView;
  /** Saves the active org choice (null clears it) and tells every listener. */
  selectOrg(org: OrgRef | null): Promise<OrganizationView>;
  acceptInvite(): Promise<OrganizationView>;
  run(origin: string, action: OrgAction): Promise<OrganizationRunResult>;
  sessionChanged(): void;
  shutdown(): void;
}
