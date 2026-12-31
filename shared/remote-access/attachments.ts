import { z } from "zod";
import { COMPOSER_ATTACHMENT_MAX_BYTES, composerAttachmentSchema } from "@shared/composerAttachments";
import { REMOTE_LIMITS } from "./constants";
import { WORKBENCH_LIMITS, WORKBENCH_ROUTE } from "./workbench";

export const REMOTE_ATTACHMENT_ROUTE = "/v1/attachments";
const maxBase64Length = Math.ceil(COMPOSER_ATTACHMENT_MAX_BYTES / 3) * 4;
export const remoteAttachmentRequestSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.string().max(255),
  data: z.string().max(maxBase64Length).regex(/^[A-Za-z0-9+/]*={0,2}$/).refine((data) => data.length % 4 === 0)
}).strict();
export const remoteAttachmentResponseSchema = z.object({ attachment: composerAttachmentSchema }).strict();

/** Only file uploads and saved files get a larger envelope; ordinary commands retain their existing bound. */
export function runtimeBodyLimit(method: string, pathname: string): number {
  if (method === "POST" && pathname === WORKBENCH_ROUTE) return WORKBENCH_LIMITS.requestBytes;
  return method === "POST" && pathname === REMOTE_ATTACHMENT_ROUTE ? maxBase64Length + 4096 : REMOTE_LIMITS.maxBodyBytes;
}
