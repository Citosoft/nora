import { mkdir } from "node:fs/promises";
import { BOT_INSTRUCTIONS_MAX } from "@shared/bots/contracts";
import { botHomeChannel, botHomeReplySchema, botHomeRequestSchema } from "@shared/bots/homeGateway";
import type { BotHomeRequest } from "@shared/ipc/types/botHomeGateway.types";
import type { BotHomeIpcDeps } from "@main/types/bots/homeIpc.types";

async function apply(deps: BotHomeIpcDeps, request: BotHomeRequest) {
  const found = deps.findBot(request.workspaceId, request.botId);
  const sharedPath = found?.sharedWorkspacePath ?? null;
  let dailyLogContent: string | undefined;
  let knowledgeContent: string | undefined;

  switch (request.kind) {
    case "read":
      break;
    case "write-file": {
      await deps.botHome.writeFile(request.botId, request.file, request.content, sharedPath);
      if (request.file === "SOUL.md" && found) {
        const nextInstructions = request.content.trim().slice(0, BOT_INSTRUCTIONS_MAX);
        if (found.bot.instructions !== nextInstructions) {
          await deps.syncSoulToBot(found.bot, nextInstructions);
        }
      }
      break;
    }
    case "delete-file":
      await deps.botHome.deleteFile(request.botId, request.file, sharedPath);
      break;
    case "save-skill":
      await deps.botHome.saveSkill(request.botId, request.skillId, request.content, sharedPath);
      break;
    case "delete-skill":
      await deps.botHome.deleteSkill(request.botId, request.skillId, sharedPath);
      break;
    case "read-daily-log": {
      const content = await deps.botHome.readDailyLog(request.botId, request.date);
      dailyLogContent = content ?? "";
      break;
    }
    case "import-knowledge":
      await deps.botHome.importKnowledge(request.botId, request.fileName, Buffer.from(request.content, request.encoding));
      break;
    case "read-knowledge": {
      const content = await deps.botHome.readKnowledge(request.botId, request.fileName);
      if (content === null) throw new Error(`No knowledge file named "${request.fileName}" was found.`);
      knowledgeContent = content;
      break;
    }
    case "delete-knowledge":
      await deps.botHome.deleteKnowledge(request.botId, request.fileName);
      break;
    case "open-folder": {
      const dir = request.target === "shared" && sharedPath
        ? deps.botHome.sharedDir(request.botId, sharedPath)
        : deps.botHome.localDir(request.botId);
      await mkdir(dir, { recursive: true });
      await deps.openFolder(dir);
      break;
    }
    default: {
      const unhandled: never = request;
      throw new Error(`Unsupported bot home request: ${JSON.stringify(unhandled)}`);
    }
  }

  const snapshot = await deps.botHome.snapshot(request.botId, sharedPath);
  return { snapshot, ...(dailyLogContent !== undefined ? { dailyLogContent } : {}), ...(knowledgeContent !== undefined ? { knowledgeContent } : {}) };
}

/** Exposes a bot's file-backed home (`SOUL.md`, `USER.md`, `MEMORY.md`, `TOOLS.md`, `HEARTBEAT.md`, `BOOTSTRAP.md`, `skills/`, `memory/`) to the window. */
export function registerBotHomeIpc(deps: BotHomeIpcDeps): () => void {
  deps.ipc.handle(botHomeChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot access bot files" };
    const parsed = botHomeRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid bot home request" };
    try {
      const result = await apply(deps, parsed.data);
      return botHomeReplySchema.parse({ ok: true, ...result });
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Bot files could not be updated" };
    }
  });
  return () => { deps.ipc.removeHandler(botHomeChannel); };
}
