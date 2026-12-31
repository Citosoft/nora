import { z } from "zod";

export const htmlPreviewChannel = "nora:html-preview:open";
/** Longer blocks stay as code. */
export const HTML_PREVIEW_MAX_LENGTH = 1_000_000;

export const htmlPreviewRequestSchema = z.object({ html: z.string().min(1).max(HTML_PREVIEW_MAX_LENGTH) }).strict();

export const htmlPreviewReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), url: z.string().min(1) }),
  z.object({ ok: z.literal(false), message: z.string() })
]);

export const HTML_PREVIEW_SIZE_MESSAGE = "nora-html-preview:size";
/** Posted by the page itself, so it is untrusted: it can only ever suggest a height. */
export const htmlPreviewSizeSchema = z.object({ type: z.literal(HTML_PREVIEW_SIZE_MESSAGE), height: z.number().finite().nonnegative() });
