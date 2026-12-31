import fs from "node:fs";
import path from "node:path";
import { isNodeError } from "@main/nodeErrors";
import type { BotAllowance } from "@main/types/remote-access/botAllowance.types";
import { botAllowanceRequestSchema } from "@shared/remote-access/botAllowance";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";

/** Shown in chats, routine history and on phones alike. */
export const BOTS_PAUSED_MESSAGE = `Your free trial of bots on servers has ended. They are kept as they are, and work again with ${NORA_PLUS_NAME}.`;

/** One small JSON file in Nora's state directory, read before routines start. One that cannot be read limits nothing. */
export function createBotAllowance(directory: string, now: () => number): BotAllowance {
  const file = path.join(directory, "bot-allowance.json");
  let until = read(file);
  return {
    set(next) {
      if (next === until) return;
      const temporary = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(botAllowanceRequestSchema.parse({ until: next })), "utf8");
      fs.renameSync(temporary, file);
      until = next;
    },
    paused: () => until !== null && Date.parse(until) <= now() ? BOTS_PAUSED_MESSAGE : null
  };
}

function read(file: string): string | null {
  try { return botAllowanceRequestSchema.parse(JSON.parse(fs.readFileSync(file, "utf8"))).until; }
  catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") console.warn("How long bots may work here could not be read; they are not limited.");
    return null;
  }
}
