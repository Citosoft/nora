import { DurableObject } from "cloudflare:workers";
import { createUserIndex } from "../core/userIndex";
import { durableObjectSql } from "./durableSql";
import type { OrgSummary } from "@shared/types/org-server/organizations.types";
import type { MembershipIndexUpdate } from "../types/core.types";
import type { OrgWorkerBindings } from "../types/env.types";

/** One Durable Object per user: the list of orgs they belong to. */
export class UserHub extends DurableObject<OrgWorkerBindings> {
  private readonly index: ReturnType<typeof createUserIndex>;

  constructor(ctx: DurableObjectState, env: OrgWorkerBindings) {
    super(ctx, env);
    this.index = createUserIndex(durableObjectSql(ctx.storage));
  }

  async list(): Promise<OrgSummary[]> {
    return this.index.list();
  }

  async count(): Promise<number> {
    return this.index.count();
  }

  async apply(updates: MembershipIndexUpdate[]): Promise<void> {
    this.index.apply(updates);
  }
}
