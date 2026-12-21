import { z } from "zod";
import { activityEventSchema } from "./activity";
import { approvalSchema } from "./approvals";
import { libraryItemIdSchema } from "./library";
import { orgIdSchema } from "./organizations";
import { noraUserIdSchema } from "./serverTokens";
import { sharedThreadIdSchema } from "./threads";

/**
 * Messages an org server pushes over its WebSocket (`GET /v1/orgs/:orgId/events`). Clients send only the text
 * `ping`, which the server answers with `pong` without waking the org, so idle connections cost nothing.
 */
export const ORG_EVENTS_PING = "ping";
export const ORG_EVENTS_PONG = "pong";

export const orgServerEventSchema = z.discriminatedUnion("type", [
  /** First message after connecting: the latest activity sequence, so a client can catch up from its own cursor. */
  z.object({ type: z.literal("hello"), orgId: orgIdSchema, latestSeq: z.number().int().nonnegative() }).strict(),
  z.object({ type: z.literal("activity"), event: activityEventSchema }).strict(),
  /** An approval was created or changed state. Desktops relay a phone push when it is addressed to them. */
  z.object({ type: z.literal("approval"), approval: approvalSchema }).strict(),
  /** Name, members or roles changed; refetch the org. */
  z.object({ type: z.literal("org-changed") }).strict(),
  z.object({ type: z.literal("library-changed"), itemId: libraryItemIdSchema }).strict(),
  /** Connector governance policies or approval webhook settings changed; refetch the org policy. */
  z.object({ type: z.literal("policy-changed") }).strict(),
  /** A shared thread the user participates in received new messages, participants, or was unshared. */
  z.object({
    type: z.literal("thread-updated"),
    threadId: sharedThreadIdSchema,
    latestSeq: z.number().int().nonnegative(),
    mentionedUserIds: z.array(noraUserIdSchema),
    deleted: z.boolean().optional()
  }).strict(),
  /** The connected member was removed; the server closes the socket after sending this. */
  z.object({ type: z.literal("removed") }).strict()
]);
