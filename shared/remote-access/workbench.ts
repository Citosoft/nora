import { z } from "zod";

/**
 * `POST /v1/workbench`: the files, Git state and terminals of a workspace on another computer. Files and Git go only to
 * runtimes that list `workspace.files`, terminals only to those that list `workspace.terminals`.
 */
export const WORKBENCH_ROUTE = "/v1/workbench";
export const WORKBENCH_LIMITS = Object.freeze({
  requestBytes: 4 * 1024 * 1024, textBytes: 1024 * 1024, imageBytes: 5 * 1024 * 1024, diffCharacters: 1024 * 1024,
  paths: 20_000, changes: 2_000, terminals: 16, terminalInput: 1_000
});
const id = z.string().min(1).max(512);
const path = z.string().min(1).max(4096);
const columns = z.number().int().min(2).max(1_000);
const rows = z.number().int().min(1).max(1_000);
/** `checkoutPath` is a Git worktree of the workspace; null is the workspace's own folder. */
const checkout = { workspaceId: id, checkoutPath: path.nullable() };

export const filesRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("files"), ...checkout }).strict(),
  z.object({ kind: z.literal("search-files"), ...checkout, query: z.string().trim().min(1).max(500), caseSensitive: z.boolean() }).strict(),
  z.object({ kind: z.literal("read-file"), ...checkout, path }).strict(),
  /** `version` is the one that was read; null creates the file. A file changed since then is left alone. */
  z.object({ kind: z.literal("write-file"), ...checkout, path, text: z.string().max(WORKBENCH_LIMITS.textBytes), version: z.string().max(128).nullable() }).strict(),
  z.object({ kind: z.literal("create-directory"), ...checkout, path }).strict(),
  z.object({ kind: z.literal("move-file"), ...checkout, path, toPath: path }).strict(),
  z.object({ kind: z.literal("delete-file"), ...checkout, path }).strict(),
  z.object({ kind: z.literal("changes"), ...checkout }).strict(),
  /** The diff of one changed file, or of one file in a commit. */
  z.object({ kind: z.literal("diff"), ...checkout, path, commit: z.string().regex(/^[0-9a-f]{7,64}$/).nullable() }).strict(),
  z.object({ kind: z.literal("commit-files"), ...checkout, commit: z.string().regex(/^[0-9a-f]{7,64}$/) }).strict(),
  z.object({ kind: z.literal("commit"), ...checkout, message: z.string().trim().min(1).max(20_000), paths: z.array(path).min(1).max(WORKBENCH_LIMITS.changes).nullable() }).strict(),
  z.object({ kind: z.literal("push"), ...checkout }).strict(),
  z.object({ kind: z.literal("pull"), ...checkout }).strict(),
  z.object({ kind: z.literal("discard"), ...checkout, path }).strict(),
  z.object({ kind: z.literal("switch-branch"), ...checkout, branch: z.string().min(1).max(255).regex(/^[^-]/) }).strict()
]);
export const terminalsRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("terminals"), workspaceId: id }).strict(),
  z.object({ kind: z.literal("open-terminal"), ...checkout, columns, rows }).strict(),
  z.object({ kind: z.literal("close-terminal"), workspaceId: id, terminalId: z.uuid() }).strict()
]);
export const workbenchRequestSchema = z.discriminatedUnion("kind", [...filesRequestSchema.options, ...terminalsRequestSchema.options]);

const changedFileSchema = z.object({ path: z.string().min(1), status: z.string().max(8), additions: z.number().int().nonnegative(), deletions: z.number().int().nonnegative() }).strict();
export const checkoutChangesSchema = z.object({
  /** Null in a folder that is not a Git repository. */
  git: z.object({
    branch: z.string().nullable(), upstream: z.string().nullable(), ahead: z.number().int().nonnegative(), behind: z.number().int().nonnegative(),
    branches: z.array(z.string()), commits: z.array(z.object({ hash: z.string(), shortHash: z.string(), subject: z.string(), author: z.string(), authoredAt: z.string() }).strict())
  }).strict().nullable(),
  files: z.array(changedFileSchema),
  truncated: z.boolean()
}).strict();
export const remoteTerminalSchema = z.object({ id: z.uuid(), name: z.string().min(1), directory: z.string(), exitCode: z.number().int().nullable() }).strict();
export const fileContentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string(), version: z.string() }).strict(),
  z.object({ kind: z.literal("image"), mimeType: z.string().startsWith("image/"), data: z.string() }).strict(),
  z.object({ kind: z.literal("unavailable"), reason: z.string().min(1) }).strict()
]);
export const workbenchResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("files"), paths: z.array(z.string()), directories: z.array(z.string()), truncated: z.boolean() }).strict(),
  z.object({ kind: z.literal("search-results"), results: z.array(z.object({ path: z.string(), lineNumber: z.number().int().nullable(), lineText: z.string().nullable(), matchCount: z.number().int() }).strict()) }).strict(),
  z.object({ kind: z.literal("file"), content: fileContentSchema }).strict(),
  z.object({ kind: z.literal("saved"), version: z.string() }).strict(),
  z.object({ kind: z.literal("done") }).strict(),
  z.object({ kind: z.literal("changes"), changes: checkoutChangesSchema }).strict(),
  z.object({ kind: z.literal("diff"), diff: z.string() }).strict(),
  z.object({ kind: z.literal("commit-files"), files: z.array(changedFileSchema) }).strict(),
  z.object({ kind: z.literal("terminals"), terminals: z.array(remoteTerminalSchema) }).strict(),
  z.object({ kind: z.literal("terminal"), terminal: remoteTerminalSchema }).strict()
]);

/**
 * `/v1/terminals/stream?ticket=…`: one terminal, live. The client opens it with how much output it already has, so a
 * dropped connection continues where it stopped, and sends a fresh ticket before `authExpiresAt`.
 */
export const terminalClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("open"), terminalId: z.uuid(), after: z.number().int().nonnegative() }).strict(),
  z.object({ type: z.literal("input"), data: z.string().min(1).max(WORKBENCH_LIMITS.terminalInput) }).strict(),
  z.object({ type: z.literal("resize"), columns, rows }).strict(),
  z.object({ type: z.literal("auth"), ticket: z.string().min(32).max(128) }).strict(),
  z.object({ type: z.literal("ping") }).strict()
]);
export const terminalServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("authenticated"), authExpiresAt: z.string().datetime() }).strict(),
  /** `end` counts all output so far. `restart` means earlier output is gone, so what the client has must be replaced. */
  z.object({ type: z.literal("output"), data: z.string(), end: z.number().int().nonnegative(), restart: z.boolean() }).strict(),
  z.object({ type: z.literal("exit"), exitCode: z.number().int() }).strict(),
  z.object({ type: z.literal("missing") }).strict(),
  z.object({ type: z.literal("pong") }).strict()
]);
