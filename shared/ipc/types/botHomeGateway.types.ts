import type { z } from "zod";
import type { botHomeChangedSchema, botHomeReplySchema, botHomeRequestSchema } from "@shared/bots/homeGateway";
import type { BotHomeSnapshot } from "@shared/types/bots/home.types";

export type BotHomeRequest = z.infer<typeof botHomeRequestSchema>;
export type BotHomeReply = z.infer<typeof botHomeReplySchema>;
export type BotHomeChanged = z.infer<typeof botHomeChangedSchema>;

export interface BotHomeBridge {
  request(input: BotHomeRequest): Promise<{ snapshot: BotHomeSnapshot; dailyLogContent?: string; knowledgeContent?: string }>;
  onChanged(listener: (event: BotHomeChanged) => void): () => void;
}
