import type { z } from "zod";
import type { htmlPreviewRequestSchema } from "@shared/conversations/htmlPreview";

export type HtmlPreviewRequest = z.infer<typeof htmlPreviewRequestSchema>;
export interface HtmlPreviewBridge {
  /** Serves the HTML on an isolated origin; the returned address loads once. */
  open(input: HtmlPreviewRequest): Promise<string>;
}
