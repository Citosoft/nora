import type { z } from "zod";
import type { botAllowanceRequestSchema, botAllowanceResponseSchema } from "@shared/remote-access/botAllowance";

export type BotAllowanceRequest = z.infer<typeof botAllowanceRequestSchema>;
export type BotAllowanceResponse = z.infer<typeof botAllowanceResponseSchema>;
