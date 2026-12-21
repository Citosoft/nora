import type { Clock, IdSource, OrgEffects, SqlDatabase } from "../types/core.types";

/** Everything one operation on one org needs. Created per call so effects never leak between operations. */
export interface OrgContext {
  readonly db: SqlDatabase;
  readonly clock: Clock;
  readonly ids: IdSource;
  readonly effects: OrgEffects;
}

export function createEffects(): OrgEffects {
  return { events: [], threadEvents: [], indexUpdates: [], removedUserIds: [], webhookDispatches: [] };
}

export function nowIso(context: OrgContext): string {
  return context.clock.now().toISOString();
}
