import { z } from "zod";
import { nativeBootSchema } from "@shared/personalization/gateway";
import { agentAccountsRequestSchema, agentAccountsResponseSchema } from "./agentAccounts";
import { botDefinitionsRequestSchema, botDefinitionsResponseSchema } from "./botDefinitions";
import { computerRoutinesRequestSchema, computerRoutinesResponseSchema } from "./botRoutines";
import { workspacesRequestSchema, workspacesResponseSchema } from "./workspaces";
import { workbenchRequestSchema, workbenchResponseSchema } from "./workbench";
import { accountPlanSchema } from "./plan";
import { installationIdSchema, runtimeEnvironmentSchema, runtimeNameSchema } from "./directory";

/** Desktop window ↔ main contract for the account's other computers, whose threads this window can open. */
export const remoteRuntimesChannel = "remote-runtimes:request";
/** Main → window: pushed with the full view whenever the list or a connection changes. */
export const remoteRuntimesChangedChannel = "remote-runtimes:changed";

export const remoteRuntimeConnectionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("connecting") }).strict(),
  z.object({ status: z.literal("online") }).strict(),
  /** Being retried; its threads cannot be read or controlled meanwhile. */
  z.object({ status: z.literal("offline"), message: z.string().min(1) }).strict(),
  /** Retrying cannot help: Nora needs updating on one side, or the computer refused this account. */
  z.object({ status: z.literal("blocked"), message: z.string().min(1) }).strict()
]);
/** Passed to `ssh` as one argument: `host`, `user@host` or a name from the user's SSH config, never an option. */
export const sshServerTargetSchema = z.object({
  destination: z.string().trim().max(320).regex(/^[A-Za-z0-9_][A-Za-z0-9_.@-]*$/, "Enter a server address such as user@example.com."),
  port: z.number().int().min(1).max(65535).nullable()
}).strict();

/** A server older than this app, which can bring it up to date over SSH. */
export const serverUpdateSchema = z.object({
  from: z.string().min(1).max(64),
  to: z.string().min(1).max(64),
  /** Where this computer last reached it; null when it was set up from another one. */
  target: sshServerTargetSchema.nullable()
}).strict();
export const remoteRuntimeSchema = z.object({
  /** The computer's own ID, used as the `environmentId` of its threads in this window. */
  runtimeId: installationIdSchema,
  name: runtimeNameSchema,
  environment: runtimeEnvironmentSchema,
  /** It has this computer's name, so it may be an old registration of it; two computers can share a name, so it may not. */
  sharesName: z.boolean(),
  connection: remoteRuntimeConnectionSchema,
  /** The Nora it runs; null until it has first connected. */
  version: z.string().min(1).max(64).nullable(),
  update: serverUpdateSchema.nullable(),
  /** What can be used from here besides its threads; nothing until it has first connected. `bots` is changing them: chatting needs only threads. */
  offers: z.object({ files: z.boolean(), terminals: z.boolean(), bots: z.boolean(), routines: z.boolean(), software: z.boolean() }).strict(),
  /** This computer can reach the server over SSH to uninstall Nora there. */
  canUninstall: z.boolean()
}).strict();
export const remoteRuntimesViewSchema = z.object({
  /** `idle` until the list is first asked for, at startup or by a window; connections open with it. */
  status: z.enum(["signed-out", "idle", "loading", "ready", "error"]),
  /** Why the list could not be refreshed; computers already known stay listed. */
  message: z.string().min(1).nullable(),
  runtimes: z.array(remoteRuntimeSchema).max(32),
  /** What is happening to the server being added or updated; null while there is none. */
  serverStep: z.string().min(1).max(200).nullable(),
  /** What the account may use; null until the account service has said. */
  plan: accountPlanSchema.nullable()
}).strict();

export const remoteRuntimesRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("view") }).strict(),
  /** Lists the account's other computers, connects to them, and retries any that are offline now. */
  z.object({ kind: z.literal("refresh") }).strict(),
  /** Changes the name every device shows for a computer; it need not be connected. */
  z.object({ kind: z.literal("rename"), runtimeId: installationIdSchema, name: runtimeNameSchema }).strict(),
  /** Takes an offline computer, or any server, off the account; `uninstall` also removes Nora from that server. */
  z.object({ kind: z.literal("remove"), runtimeId: installationIdSchema, uninstall: z.boolean() }).strict()
]);
export const remoteRuntimesReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), view: remoteRuntimesViewSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Sets up servers over SSH from this computer, one at a time. The step it is at is pushed with the view. */
export const remoteServersChannel = "remote-runtimes:servers";
export const serverSetupRequestSchema = z.discriminatedUnion("kind", [
  /** Adds a server to the account, installing Nora there first when the user agreed to it. */
  z.object({ kind: z.literal("add"), target: sshServerTargetSchema, install: z.boolean() }).strict(),
  /** Installs this app's version on a server that is already on the account. */
  z.object({ kind: z.literal("update"), runtimeId: installationIdSchema, target: sshServerTargetSchema }).strict()
]);
export const remoteServersRequestSchema = z.discriminatedUnion("kind", [
  ...serverSetupRequestSchema.options,
  z.object({ kind: z.literal("cancel") }).strict()
]);
export const serverSetupOutcomeSchema = z.discriminatedUnion("status", [
  /** `note` is something the user should still do on the server. */
  z.object({ status: z.literal("done"), runtimeId: installationIdSchema, note: z.string().min(1).nullable() }).strict(),
  /** Nothing was added; the user has to agree to installing Nora there. */
  z.object({ status: z.literal("not-installed") }).strict(),
  z.object({ status: z.literal("cancelled") }).strict()
]);
export const remoteServersReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), outcome: serverSetupOutcomeSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Finds folders on another computer and adds workspaces there. */
export const remoteWorkspacesChannel = "remote-runtimes:workspaces";
export const remoteWorkspacesRequestSchema = z.object({ runtimeId: installationIdSchema, request: workspacesRequestSchema }).strict();
export const remoteWorkspacesReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), response: workspacesResponseSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Uses the files, Git and terminals of another computer's workspaces. */
export const remoteWorkbenchChannel = "remote-runtimes:workbench";
export const remoteWorkbenchRequestSchema = z.object({ runtimeId: installationIdSchema, request: workbenchRequestSchema }).strict();
export const remoteWorkbenchReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), response: workbenchResponseSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Shows another computer's terminal in this window. Its output follows as events. */
export const remoteTerminalChannel = "remote-runtimes:terminal";
/** Main → window. */
export const remoteTerminalEventChannel = "remote-runtimes:terminal-event";
export const remoteTerminalActionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("watch") }).strict(),
  z.object({ kind: z.literal("input"), data: z.string().max(1024 * 1024) }).strict(),
  z.object({ kind: z.literal("resize"), columns: z.number().int().min(2).max(1_000), rows: z.number().int().min(1).max(1_000) }).strict(),
  z.object({ kind: z.literal("unwatch") }).strict()
]);
export const remoteTerminalRequestSchema = z.object({ runtimeId: installationIdSchema, terminalId: z.uuid(), action: remoteTerminalActionSchema }).strict();
export const remoteTerminalReplySchema = z.discriminatedUnion("ok", [
  /** What is already known of its output, for `watch`. */
  z.object({ ok: z.literal(true), output: z.string() }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
export const remoteTerminalEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("output"), data: z.string() }).strict(),
  z.object({ kind: z.literal("connected") }).strict(),
  z.object({ kind: z.literal("reconnecting") }).strict(),
  z.object({ kind: z.literal("exit"), exitCode: z.number().int() }).strict(),
  /** It was closed, or that computer restarted Nora. */
  z.object({ kind: z.literal("missing") }).strict()
]);
export const remoteTerminalUpdateSchema = z.object({ runtimeId: installationIdSchema, terminalId: z.uuid(), event: remoteTerminalEventSchema }).strict();

/** Creates, changes and deletes another computer's bots. */
export const remoteBotsChannel = "remote-runtimes:bots";
export const remoteBotsRequestSchema = z.object({ runtimeId: installationIdSchema, request: botDefinitionsRequestSchema }).strict();
export const remoteBotsReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), response: botDefinitionsResponseSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Reads, edits and starts the routines that run on another computer. */
export const remoteRoutinesChannel = "remote-runtimes:routines";
export const remoteRoutinesRequestSchema = z.object({ runtimeId: installationIdSchema, request: computerRoutinesRequestSchema }).strict();
export const remoteRoutinesReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), response: computerRoutinesResponseSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Reads and signs in the agents on another computer. */
export const remoteAgentsChannel = "remote-runtimes:agents";
export const remoteAgentsRequestSchema = z.object({ runtimeId: installationIdSchema, request: agentAccountsRequestSchema }).strict();
export const remoteAgentsReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), response: agentAccountsResponseSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

/** Reads one computer's workspaces, providers and bots, which this window needs to open its threads. */
export const remoteBootChannel = "remote-runtimes:boot";
export const remoteBootRequestSchema = z.object({ runtimeId: installationIdSchema }).strict();
export const remoteBootReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), boot: nativeBootSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
