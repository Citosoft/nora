import { createOrgHubCore } from "../../src/core/orgHubCore";
import { createSqliteDatabase } from "./sqliteDatabase";
import type { Actor, SqlDatabase } from "../../src/types/core.types";
import type { CoreHarness } from "../types/coreHarness.types";

export const ORG_ID = "org_aaaaaaaaaaaaaaaaaaaa";
export const ADA: Actor = { userId: "user_ada", email: "ada@acme.com", emailVerified: true, name: "Ada" };
export const BOB: Actor = { userId: "user_bob", email: "bob@acme.com", emailVerified: true, name: "Bob" };
export const CY: Actor = { userId: "user_cy", email: "cy@other.com", emailVerified: true, name: "Cy" };
export const EVE: Actor = { userId: "user_eve", email: "eve@acme.com", emailVerified: false, name: "Eve" };

export function createCoreHarness(db: SqlDatabase = createSqliteDatabase()): CoreHarness {
  let now = Date.parse("2026-12-01T09:00:00.000Z");
  let counter = 0;
  const core = createOrgHubCore({
    db,
    clock: { now: () => new Date(now) },
    ids: { next: (prefix) => `${prefix}_${String(++counter).padStart(20, "0")}` },
    charges: true,
    onInternalError: (error) => { throw error; }
  });
  return {
    core,
    call: (actor, operation) => core.execute(actor, operation).result,
    ok(actor, operation) {
      const result = core.execute(actor, operation).result;
      if (!result.ok) throw new Error(`${operation.kind} failed: ${result.code} ${result.message}`);
      return result.value;
    },
    advance(milliseconds) { now += milliseconds; },
    now: () => new Date(now)
  };
}

/** Creates an org owned by Ada and joins the given actors with the given roles through real invites. */
export function orgWith(h: CoreHarness, members: ReadonlyArray<[Actor, "admin" | "builder" | "member"]> = []): void {
  h.ok(ADA, { kind: "create", orgId: ORG_ID, name: "Acme" });
  members.forEach(([actor, role], index) => {
    const codeHash = `hash-${role}-${index}`;
    const email = role === "admin" ? actor.email : null;
    h.ok(ADA, { kind: "create-invite", codeHash, input: { role, email, emailDomain: null, expiresInHours: 24, maxUses: 1 } });
    h.ok(actor, { kind: "accept-invite", codeHash });
  });
}
