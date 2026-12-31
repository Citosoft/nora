import { z } from "zod";
import { pausedRoutineInputSchema, ROUTINES_PER_BOT_MAX } from "@shared/bots/routines/contracts";
import { botDefinitionSchema, botIdSchema, botScopeSchema } from "@shared/bots/contracts";

/**
 * `POST /v1/bots/definitions`: creates, changes and deletes a computer's bots with everything another desktop's editor sets,
 * where phones send only the few fields they show. Sent only to runtimes that list `bots.definitions`.
 */
export const botDefinitionsRequestSchema = z.discriminatedUnion("kind", [
  /** No previous scope creates the bot; otherwise `bot.revision` is the revision that was edited. */
  z.object({ kind: z.literal("save"), bot: botDefinitionSchema, previousScope: botScopeSchema.nullable(),
    /** Has a new bot introduce itself and set itself up in its first chat. */
    seedBootstrap: z.boolean(),
    /** Paused routines for a new bot, sent only to runtimes that list `routines.manage`. */
    initialRoutines: z.array(pausedRoutineInputSchema).max(ROUTINES_PER_BOT_MAX).optional() }).strict(),
  z.object({ kind: z.literal("delete"), botId: botIdSchema, scope: botScopeSchema }).strict()
]);
/** The computer's bots are read again with its workspaces, so nothing is repeated here. */
export const botDefinitionsResponseSchema = z.object({ done: z.literal(true) }).strict();
