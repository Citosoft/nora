import { z } from "zod";

/**
 * `POST /v1/workspaces`: finds folders on a computer and offers them as workspaces there. Sent only to runtimes that list
 * `workspaces.add`. A clone can outlast any one request, so it runs on the computer and is asked about by ID.
 */
const path = z.string().min(1).max(4096);
const workspaceId = z.string().min(1).max(512);

export const workspacesRequestSchema = z.discriminatedUnion("kind", [
  /** `~` is the home folder. */
  z.object({ kind: z.literal("browse"), path }).strict(),
  z.object({ kind: z.literal("add"), path }).strict(),
  z.object({ kind: z.literal("clone"), repository: z.string().trim().min(1).max(2048), parentPath: path }).strict(),
  z.object({ kind: z.literal("clone-status"), cloneId: z.uuid() }).strict(),
  z.object({ kind: z.literal("cancel-clone"), cloneId: z.uuid() }).strict()
]);

export const folderListingSchema = z.object({
  currentPath: path, parentPath: path.nullable(), homeDirectory: path.nullable(), isGitRepository: z.boolean(),
  entries: z.array(z.object({ name: z.string().min(1), path, isGitRepository: z.boolean(), isHidden: z.boolean() }).strict())
}).strict();

export const cloneStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("running"), detail: z.string() }).strict(),
  z.object({ status: z.literal("done"), workspaceId }).strict(),
  z.object({ status: z.literal("failed"), message: z.string().min(1) }).strict()
]);

export const workspacesResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("folders"), listing: folderListingSchema }).strict(),
  z.object({ kind: z.literal("added"), workspaceId }).strict(),
  z.object({ kind: z.literal("clone"), cloneId: z.uuid(), state: cloneStateSchema }).strict()
]);
