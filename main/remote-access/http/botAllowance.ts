import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { botAllowanceRequestSchema, botAllowanceResponseSchema } from "@shared/remote-access/botAllowance";
import { isNoraChat } from "@shared/bots/noraChat";
import { chattableBots } from "./botChats";
import { RuntimeFailure } from "./failure";

export function handleBotAllowanceRequest(options: RuntimeApiOptions, body: unknown): Response {
  if (!options.botAllowance) throw new RuntimeFailure("unavailable", "Bots are not limited on this computer.");
  options.botAllowance.set(botAllowanceRequestSchema.parse(body).until);
  const bots = chattableBots(options.boot()).filter((bot) => !isNoraChat(bot.id)).length;
  return Response.json(botAllowanceResponseSchema.parse({ bots }));
}
