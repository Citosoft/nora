import { ORG_LIMITS } from "@shared/org-server/constants";
import { roleAllows } from "@shared/org-server/roles";
import type { UsageSummary, UsageSummaryQuery } from "@shared/types/org-server/usage.types";
import type { OrgContext } from "../context";
import { requireMember } from "../members";
import { OrgFailure } from "../orgFailure";
import { readUsageMemberView } from "../policies";
import { inclusiveDays } from "./days";
import { queryByCategory, queryByDay, queryByMember, queryByModel, queryByOrigin, queryByTool, queryTotals } from "./summaryQueries";
import type { Actor } from "../../types/core.types";
import type { UsageRowFilter } from "../../types/usage.types";

/**
 * Aggregates usage over an inclusive UTC day range. Members with `usage.view` see the whole org; everyone else sees
 * only their own usage, and the `scope` field says which the caller got. When the org keeps usage anonymous, an
 * org-scope summary leaves `byMember` empty; a self-scope summary always includes the caller's own row.
 */
export function usageSummary(context: OrgContext, actor: Actor, query: UsageSummaryQuery): UsageSummary {
  const { member } = requireMember(context, actor);
  if (inclusiveDays(query.from, query.to) > ORG_LIMITS.usageSummaryMaxDays) {
    throw new OrgFailure("invalid", `Choose a range of at most ${ORG_LIMITS.usageSummaryMaxDays} days.`);
  }
  const scope = roleAllows(member.role, "usage.view") ? "org" : "self";
  const filter: UsageRowFilter = { from: query.from, to: query.to, userId: scope === "org" ? null : actor.userId };
  const memberView = readUsageMemberView(context);
  const namesMembers = scope === "self" || memberView === "named";
  return {
    from: query.from,
    to: query.to,
    scope,
    memberView,
    totals: queryTotals(context, filter),
    byDay: queryByDay(context, filter),
    byMember: namesMembers ? queryByMember(context, filter) : [],
    byCategory: queryByCategory(context, filter),
    byModel: queryByModel(context, filter),
    byOrigin: queryByOrigin(context, filter),
    byTool: queryByTool(context, filter)
  };
}
