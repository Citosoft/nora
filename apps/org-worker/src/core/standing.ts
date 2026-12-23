import type { OrgRestriction } from "@shared/types/org-server/billing.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { OrgStanding } from "../types/billing.types";
import type { SqlDatabase } from "../types/core.types";
import type { OrgOperation } from "../types/operations.types";
import { metaNumber, setMetaNumber } from "./meta";
import { OrgFailure } from "./orgFailure";

const PEOPLE_KEY = "billing_reported_seats";
const CHECKED_KEY = "billing_checked_at";
const READ_ONLY_KEY = "billing_read_only_from";

export function loadStanding(db: SqlDatabase): OrgStanding {
  const readOnlyFrom = metaNumber(db, READ_ONLY_KEY);
  return { people: metaNumber(db, PEOPLE_KEY), checkedAt: metaNumber(db, CHECKED_KEY) ?? 0, readOnlyFrom: readOnlyFrom === 0 ? null : readOnlyFrom };
}

export function saveStanding(db: SqlDatabase, { people, checkedAt, readOnlyFrom }: OrgStanding): void {
  if (people !== null) setMetaNumber(db, PEOPLE_KEY, people);
  setMetaNumber(db, CHECKED_KEY, checkedAt);
  setMetaNumber(db, READ_ONLY_KEY, readOnlyFrom ?? 0);
}

/**
 * Only an answer from billing after the deadline makes an organisation read-only, so one that paid in time is never
 * locked by old news, and nobody is locked while billing cannot be reached.
 */
export function isReadOnly({ readOnlyFrom, checkedAt }: OrgStanding, now: number): boolean {
  return readOnlyFrom !== null && readOnlyFrom <= now && checkedAt >= readOnlyFrom;
}

/** Whether a deadline has passed that the latest answer is too old to confirm or lift. */
export function needsConfirming({ readOnlyFrom, checkedAt }: OrgStanding, now: number, freshForMs: number): boolean {
  return readOnlyFrom !== null && readOnlyFrom <= now && now - checkedAt >= freshForMs;
}

/** What to tell a member. Only owners can do anything about a coming deadline, so only they are warned. */
export function restrictionFor(role: OrgRole, standing: OrgStanding, now: number): OrgRestriction | null {
  if (standing.readOnlyFrom === null) return null;
  const from = new Date(standing.readOnlyFrom).toISOString();
  if (isReadOnly(standing, now)) return { state: "read-only", from };
  return role === "owner" ? { state: "due", from } : null;
}

/**
 * What a read-only organisation stops: anything that adds to it or changes how it works. Reading, answering what is
 * already waiting, tidying up, leaving, changing roles (so someone else can take over paying) and deleting still work.
 * Usage records are still taken, because desktops would otherwise throw them away.
 */
const STOPPED_WHEN_READ_ONLY: Readonly<Record<OrgOperation["kind"], boolean>> = {
  create: false,
  detail: false,
  rename: true,
  delete: false,
  "billed-org": false,
  "save-standing": false,
  "update-member": false,
  "remove-member": false,
  "list-invites": false,
  "create-invite": true,
  "revoke-invite": false,
  "accept-invite": true,
  "list-library": false,
  "get-library-item": false,
  "get-library-version": false,
  publish: true,
  "record-install": false,
  "remove-library-item": false,
  "create-approval": true,
  "list-approvals": false,
  "get-approval": false,
  "respond-approval": false,
  "cancel-approval": false,
  "get-policy": false,
  "update-policy": true,
  "ingest-usage": false,
  "usage-summary": false,
  "list-activity": false,
  "list-threads": false,
  "create-thread": true,
  "get-thread": false,
  "post-thread-messages": true,
  "add-thread-participants": true,
  "remove-thread-participant": false,
  "mark-thread-read": false,
  "delete-thread": false
};

export const stoppedWhenReadOnly = (operation: OrgOperation): boolean => STOPPED_WHEN_READ_ONLY[operation.kind];

export const readOnlyFailure = (): OrgFailure =>
  new OrgFailure("forbidden", "This organisation is read-only until its billing is sorted out. An owner can do that on the Billing page in a web browser.");
