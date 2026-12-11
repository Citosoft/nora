import { DIRECT_BINDING } from "@shared/bots/chats";
import { findDirectChat } from "@shared/bots/directChats";
import { buildBotIntroInstruction } from "@shared/bots/intro";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotIntroDeps } from "@main/types/bots/chats.types";

/** Opens (or reuses) a newly created bot's direct chat and triggers its opening introduction DM. */
export async function sendBotCreatedIntro(deps: BotIntroDeps, bot: BotDefinition, workspace: NativeWorkspace | null): Promise<string | null> {
  const target = workspace ?? deps.workspaces()[0] ?? null;
  if (!target) return null;
  const existing = findDirectChat(deps.host.summaries(), bot);
  const conversationId = existing
    ? existing.conversation.id
    : (await deps.host.execute({
        kind: "create",
        commandId: deps.nextId(),
        conversationId: deps.nextId(),
        title: bot.name,
        workspace: { ...target.workspace, access: "read" },
        provider: { ...DIRECT_BINDING },
        parentId: null,
        direct: { botId: bot.id, workspaceId: target.id }
      })).conversationId;
  await deps.host.execute({
    kind: "submit",
    commandId: deps.nextId(),
    conversationId,
    runId: deps.nextId(),
    instruction: buildBotIntroInstruction(bot.name, bot.role),
    workspaceId: target.id
  });
  return conversationId;
}
