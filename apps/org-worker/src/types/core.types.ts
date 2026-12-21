import type { OrgServerErrorCode, OrgServerEvent } from "@shared/types/org-server/activity.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";

/**
 * Ports the host-agnostic core depends on. The Cloudflare adapters (Durable Object SQLite, alarms, WebSockets) and
 * the self-host adapters implement these; the core never imports a platform API.
 */
export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

/** Synchronous so a whole operation runs without yielding, which makes each org's writes race-free. */
export interface SqlDatabase {
  all(sql: string, ...params: SqlValue[]): SqlRow[];
  run(sql: string, ...params: SqlValue[]): void;
  transaction<T>(work: () => T): T;
}

export interface Clock {
  now(): Date;
}

export interface IdSource {
  /** A prefixed random ID such as `apr_…`. */
  next(prefix: "org" | "inv" | "lib" | "apr" | "thr"): string;
}

/** Who is calling, taken from their verified server token. */
export interface Actor {
  readonly userId: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

/** A change to a user's list of orgs, applied by the caller to that user's index. */
export type MembershipIndexUpdate =
  | { readonly kind: "upsert"; readonly userId: string; readonly orgId: string; readonly name: string; readonly role: OrgRole; readonly joinedAt: string }
  | { readonly kind: "remove"; readonly userId: string; readonly orgId: string };

/** Outgoing webhook notification queued when an approval is created; never includes confidential body text. */
export interface ApprovalWebhookNotification {
  readonly url: string;
  readonly orgId: string;
  readonly orgName: string;
  readonly approvalId: string;
  readonly title: string;
  readonly requestedBy: string;
}

/** A shared-thread event delivered only to WebSockets belonging to listed participants. */
export interface ScopedThreadEvent {
  readonly recipientUserIds: readonly string[];
  readonly event: Extract<OrgServerEvent, { type: "thread-updated" }>;
}

/** Side effects an operation produces; the host delivers them after the operation commits. */
export interface OrgEffects {
  readonly events: OrgServerEvent[];
  readonly threadEvents: ScopedThreadEvent[];
  readonly indexUpdates: MembershipIndexUpdate[];
  /** Members removed by this operation, whose live connections the host closes. */
  readonly removedUserIds: string[];
  readonly webhookDispatches: ApprovalWebhookNotification[];
}

export type OrgResult<T> =
  | {
    readonly ok: true;
    readonly value: T;
    readonly indexUpdates: readonly MembershipIndexUpdate[];
    readonly webhookDispatches?: readonly ApprovalWebhookNotification[];
  }
  | { readonly ok: false; readonly code: OrgServerErrorCode; readonly message: string };

/** What the public join page may show about an invite. Only someone holding the code can ask. */
export type InvitePreview =
  | { readonly status: "valid"; readonly orgName: string; readonly role: OrgRole }
  | { readonly status: "expired" | "revoked" | "used-up" | "invalid" };
