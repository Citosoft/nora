import { z } from "zod";
import type { ComposerAttachment } from "@shared/types/agentInput.types";

export const COMPOSER_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
export const COMPOSER_ATTACHMENT_MAX_COUNT = 10;

/** A file copied into app-owned storage; `path` is only trusted after main checks it is still Nora's. */
export const composerAttachmentSchema = z.object({
  id: z.string().min(1).max(512), name: z.string().min(1).max(255), path: z.string().min(1).max(32768),
  mimeType: z.string().min(1).max(255), size: z.number().int().min(0).max(COMPOSER_ATTACHMENT_MAX_BYTES)
}).strict() satisfies z.ZodType<ComposerAttachment>;
