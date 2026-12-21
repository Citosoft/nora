import {
  inboxCommandRequestSchema,
  inboxResponseSchema,
  readOrgThreadRemoteQuerySchema,
  readOrgThreadRemoteResponseSchema,
  replyOrgThreadRemoteRequestSchema,
  replyOrgThreadRemoteResponseSchema,
  respondOrgApprovalRemoteRequestSchema,
  respondOrgApprovalRemoteResponseSchema
} from "@shared/remote-access/runtimeApi";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { RuntimeFailure } from "./failure";

/**
 * Remote inbox marks and responses to pending personal workflow approvals.
 * Workflow decisions are recorded with the stage result.
 */
export function applyRemoteInboxCommand(options: RuntimeApiOptions, body: unknown): Response {
  const input = inboxCommandRequestSchema.safeParse(body);
  if (!input.success) throw new RuntimeFailure("invalid", input.error.issues[0]?.message ?? "This inbox change is not valid.");
  try { return Response.json(inboxResponseSchema.parse(options.inbox.execute(input.data.command))); }
  catch (error) { throw new RuntimeFailure("conflict", error instanceof Error ? error.message : "The inbox could not be updated."); }
}

export async function respondRemoteOrgApproval(options: RuntimeApiOptions, body: unknown): Promise<Response> {
  if (!options.respondOrgApproval) throw new RuntimeFailure("unavailable", "Organisation approvals are not available on this computer.");
  const input = respondOrgApprovalRemoteRequestSchema.safeParse(body);
  if (!input.success) throw new RuntimeFailure("invalid", input.error.issues[0]?.message ?? "This approval response is not valid.");
  try {
    const approval = await options.respondOrgApproval(input.data);
    return Response.json(respondOrgApprovalRemoteResponseSchema.parse({ approval }));
  } catch (error) {
    throw new RuntimeFailure("conflict", error instanceof Error ? error.message : "Could not record your approval response.");
  }
}

export async function readRemoteOrgThread(options: RuntimeApiOptions, query: URLSearchParams): Promise<Response> {
  if (!options.readOrgThread) throw new RuntimeFailure("unavailable", "Shared threads are not available on this computer.");
  const input = readOrgThreadRemoteQuerySchema.safeParse(Object.fromEntries(query));
  if (!input.success) throw new RuntimeFailure("invalid", input.error.issues[0]?.message ?? "This shared thread request is not valid.");
  try {
    const result = await options.readOrgThread(input.data);
    return Response.json(readOrgThreadRemoteResponseSchema.parse(result));
  } catch (error) {
    throw new RuntimeFailure("conflict", error instanceof Error ? error.message : "Could not load this shared thread.");
  }
}

export async function replyRemoteOrgThread(options: RuntimeApiOptions, body: unknown): Promise<Response> {
  if (!options.replyOrgThread) throw new RuntimeFailure("unavailable", "Shared threads are not available on this computer.");
  const input = replyOrgThreadRemoteRequestSchema.safeParse(body);
  if (!input.success) throw new RuntimeFailure("invalid", input.error.issues[0]?.message ?? "This thread reply is not valid.");
  try {
    const result = await options.replyOrgThread(input.data);
    return Response.json(replyOrgThreadRemoteResponseSchema.parse(result));
  } catch (error) {
    throw new RuntimeFailure("conflict", error instanceof Error ? error.message : "Could not post your reply.");
  }
}
