import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { botIdSchema } from "@shared/bots/contracts";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import { isNodeError } from "@main/nodeErrors";
import type { PhoneMutedBots } from "@main/types/inbox/phonePush.types";

const fileSchema = z.object({ mutedBotIds: z.array(botIdSchema) }).strict();
/** Work threads sit one or two levels below a bot's chat; the bound only guards against a corrupt parent loop. */
const MAX_PARENT_DEPTH = 8;

/** The muted bots, in one small JSON file in Nora's state directory. A file that cannot be read mutes nobody. */
export function createPhoneMutedBots(directory: string): PhoneMutedBots {
  const file = path.join(directory, "phone-muted-bots.json");
  let muted = read(file);
  return {
    has: (botId) => muted.has(botId),
    set(botId, value) {
      const next = new Set(muted);
      if (value) next.add(botId); else next.delete(botId);
      const temporary = `${file}.${process.pid}.tmp`;
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(temporary, JSON.stringify(fileSchema.parse({ mutedBotIds: [...next] })), "utf8");
      fs.renameSync(temporary, file);
      muted = next;
    }
  };
}

function read(file: string): Set<string> {
  try {
    const parsed = fileSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    if (parsed.success) return new Set(parsed.data.mutedBotIds);
    console.warn("Phone notification choices for bots could not be read; every bot notifies.");
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") console.warn("Phone notification choices for bots could not be read; every bot notifies.");
  }
  return new Set();
}

/** The bot an inbox item is about: its own thread's bot, or the bot whose chat the thread's work belongs to. */
export function inboxItemBotId(item: InboxItem, conversation: (id: string) => Conversation | null): string | null {
  if (item.kind !== "request" && item.kind !== "outcome") return null;
  let current: Conversation | null = item.conversation;
  for (let depth = 0; current && depth < MAX_PARENT_DEPTH; depth += 1) {
    const botId = current.direct?.botId ?? current.bot?.botId;
    if (botId) return botId;
    current = current.parentId ? conversation(current.parentId) : null;
  }
  return null;
}
