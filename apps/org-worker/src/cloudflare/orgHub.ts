import { DurableObject } from "cloudflare:workers";
import { ORG_EVENTS_PING, ORG_EVENTS_PONG } from "@shared/org-server/events";
import { canViewApproval } from "../core/approvals";
import { createOrgHubCore, type OrgHubCore } from "../core/orgHubCore";
import { randomIds } from "../core/randomIds";
import { durableObjectSql } from "./durableSql";
import { CONNECT_HEADERS } from "./connectHeaders";
import type { OrgServerEvent } from "@shared/types/org-server/activity.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { Actor, InvitePreview, OrgEffects, OrgResult } from "../types/core.types";
import type { OrgOperation } from "../types/operations.types";
import type { OrgWorkerBindings } from "../types/env.types";

/**
 * One Durable Object per org: its SQLite database, its live WebSocket connections and its approval-expiry alarm.
 * Connections use the hibernation API and pings are answered without waking the object, so idle members cost
 * nothing.
 */
export class OrgHub extends DurableObject<OrgWorkerBindings> {
  private readonly core: OrgHubCore;

  constructor(ctx: DurableObjectState, env: OrgWorkerBindings) {
    super(ctx, env);
    this.core = createOrgHubCore({
      db: durableObjectSql(ctx.storage),
      clock: { now: () => new Date() },
      ids: randomIds,
      onInternalError: (error) => console.error("Org operation failed", error instanceof Error ? error.message : "unknown error")
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ORG_EVENTS_PING, ORG_EVENTS_PONG));
  }

  async call(actor: Actor, operation: OrgOperation): Promise<OrgResult<unknown>> {
    const outcome = this.core.execute(actor, operation);
    await this.deliver(outcome.effects);
    return outcome.result;
  }

  async memberRole(userId: string): Promise<OrgRole | null> {
    return this.core.memberRole(userId);
  }

  async previewInvite(codeHash: string): Promise<InvitePreview> {
    return this.core.previewInvite(codeHash);
  }

  /** WebSocket upgrades only; the Worker has already authenticated the member and passes who they are. */
  override async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get(CONNECT_HEADERS.userId);
    const orgId = request.headers.get(CONNECT_HEADERS.orgId);
    if (userId === null || orgId === null || this.core.memberRole(userId) === null) return new Response(null, { status: 404 });
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server, [userId]);
    send(server, { type: "hello", orgId, latestSeq: this.core.latestSeq() });
    return new Response(null, { status: 101, webSocket: client });
  }

  override async alarm(): Promise<void> {
    await this.deliver(this.core.expireDue());
  }

  override async webSocketMessage(): Promise<void> {
    // Clients only send pings, which the auto-response answers; anything else is ignored.
  }

  override async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    socket.close(code === 1005 ? 1000 : code);
  }

  private async deliver(effects: OrgEffects): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      const userId = this.ctx.getTags(socket)[0];
      const role = userId !== undefined ? this.core.memberRole(userId) : null;
      for (const event of effects.events) {
        if (event.type === "approval") {
          if (userId === undefined || role === null || !canViewApproval({ userId, role }, event.approval)) continue;
        }
        send(socket, event);
      }
      if (userId !== undefined && role !== null) {
        for (const scoped of effects.threadEvents) {
          if (scoped.recipientUserIds.includes(userId)) send(socket, scoped.event);
        }
      }
    }
    for (const userId of effects.removedUserIds) {
      for (const socket of this.ctx.getWebSockets(userId)) {
        send(socket, { type: "removed" });
        socket.close(4001, "Removed from organisation");
      }
    }
    await this.scheduleExpiry();
  }

  private async scheduleExpiry(): Promise<void> {
    const next = this.core.nextExpiry();
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(next.getTime());
  }
}

function send(socket: WebSocket, event: OrgServerEvent): void {
  try {
    socket.send(JSON.stringify(event));
  } catch {
    // A socket closing mid-send is expected; the client reconnects and catches up from its cursor.
  }
}
