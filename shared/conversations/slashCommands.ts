import { z } from "zod";
import { providerKindSchema } from "@shared/providers/providerKinds";

export const slashCommandsChannel = "nora:slash-commands:list";

export const slashCommandKindSchema = z.enum(["command", "agent", "skill"]);
export const slashCommandSourceSchema = z.enum(["claude", "acp", "nora"]);

export const slashCommandEntrySchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  argumentHint: z.string().nullable().optional(),
  aliases: z.array(z.string().min(1)).optional(),
  kind: slashCommandKindSchema,
  source: slashCommandSourceSchema
});

export const slashCommandsRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  providerKind: providerKindSchema,
  instanceId: z.string().min(1).optional(),
  workspacePath: z.string().min(1),
  nativeConversationId: z.string().min(1).nullable().optional()
});

export const slashCommandsReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), commands: z.array(slashCommandEntrySchema) }),
  z.object({ ok: z.literal(false), message: z.string() })
]);
