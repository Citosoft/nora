import { findEffectiveBot } from "@shared/bots/catalog";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { Conversation, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";

/** The open workspace a tool call names, by id or (case-insensitively) by name. Names can repeat, so an ambiguous one asks for the id. */
export function findWorkspace(workspaces: readonly NativeWorkspace[], target: string): NativeWorkspace {
  const wanted = target.trim();
  const byId = workspaces.find((entry) => entry.id === wanted);
  if (byId) return byId;
  const named = workspaces.filter((entry) => entry.name.toLocaleLowerCase() === wanted.toLocaleLowerCase());
  if (named.length === 1) return named[0];
  const listed = (entries: readonly NativeWorkspace[]): string => entries.map((entry) => `${entry.name} (id ${entry.id})`).join(", ") || "none";
  if (named.length) throw new Error(`Several workspaces are called "${target}". Pass an id: ${listed(named)}.`);
  throw new Error(`No open workspace matches "${target}". Available: ${listed(workspaces)}.`);
}

/** Where a thread's delegated work runs: its own checkout, or the main checkout of another workspace it names. */
export function resolveWorkspaceTarget(options: Pick<NoraToolOperationOptions, "boot">, caller: Conversation, target: string | undefined): WorkspaceRef {
  if (!target) return caller.workspace;
  const boot = options.boot();
  const entry = findWorkspace(boot.workspaces, target);
  if (entry.id === caller.workspace.projectId) return caller.workspace;
  // A bot kept to one workspace must not reach others by delegating to a plain model.
  if (caller.bot && !findEffectiveBot(boot.personalization.bots, entry.id, boot.sharedBots, caller.bot.botId)) {
    throw new Error(`${caller.bot.name} is not available in ${entry.name}, so it cannot start threads there.`);
  }
  return entry.workspace;
}
