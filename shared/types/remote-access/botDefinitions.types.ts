import type { z } from "zod";
import type { botDefinitionsRequestSchema, botDefinitionsResponseSchema } from "@shared/remote-access/botDefinitions";

export type BotDefinitionsRequest = z.infer<typeof botDefinitionsRequestSchema>;
export type BotDefinitionsResponse = z.infer<typeof botDefinitionsResponseSchema>;
