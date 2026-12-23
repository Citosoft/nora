import type { Actor } from "../types/core.types";
import type { BilledOrg, StandingReporter, StandingReporterDeps } from "../types/billing.types";
import type { OrgContext } from "./context";
import { requirePermission } from "./members";
import { integer, text } from "./rows";
import { needsConfirming } from "./standing";

const REPORT_INTERVAL_MS = 60 * 60 * 1000;
const CONFIRM_INTERVAL_MS = 30 * 1000;

export function billedOrg(context: OrgContext): BilledOrg | null {
  const org = context.db.all("SELECT id, name, created_at FROM org LIMIT 1")[0];
  if (org === undefined) return null;
  const people = integer(context.db.all("SELECT COUNT(*) AS count FROM members")[0] ?? { count: 0 }, "count");
  return { orgId: text(org, "id"), name: text(org, "name"), people, createdAt: text(org, "created_at") };
}

/**
 * Billing belongs to owners, who alone hold `org.manage`. It has no permission of its own because released desktops
 * reject an organisation that lists a permission they do not know.
 */
export function requireBilledOrg(context: OrgContext, actor: Actor): BilledOrg {
  requirePermission(context, actor, "org.manage");
  const org = billedOrg(context);
  if (org === null) throw new Error("A member's organisation has no record");
  return org;
}

/**
 * Keeps this org and billing in step. Reports run one after another and read the org when they start, so the last one
 * sent is always the latest. A failed report changes nothing here and is tried again on the next use.
 */
export function createStandingReporter({ source, billing, clock, onError }: StandingReporterDeps): StandingReporter {
  let queue: Promise<void> = Promise.resolve();
  const reportWhen = (due: (people: number, now: number) => boolean): Promise<void> => {
    queue = queue.then(async () => {
      const org = source.billedOrg();
      if (org === null || !due(org.people, clock.now().getTime())) return;
      const { orgId, people, createdAt } = org;
      const { readOnlyFrom } = await billing.report(orgId, { people, createdAt });
      // The organisation may have been deleted meanwhile, which must leave nothing stored.
      if (source.billedOrg() === null) return;
      source.saveStanding({ people, checkedAt: clock.now().getTime(), readOnlyFrom: readOnlyFrom === null ? null : Date.parse(readOnlyFrom) });
    }).catch(onError);
    return queue;
  };
  return {
    used: () => reportWhen((people, now) => people !== source.standing().people || now - source.standing().checkedAt >= REPORT_INTERVAL_MS),
    confirm: () => reportWhen((_people, now) => needsConfirming(source.standing(), now, CONFIRM_INTERVAL_MS))
  };
}
