import { htmlPreviewChannel, htmlPreviewRequestSchema } from "@shared/conversations/htmlPreview";
import { buildHtmlPreview } from "@main/helpers/htmlPreview";
import type { HtmlPreviewIpcDeps } from "@main/types/execution/htmlPreview.types";

/** Serves HTML from a thread's messages on an origin of its own, away from the window's. */
export function registerHtmlPreviewIpc(deps: HtmlPreviewIpcDeps): () => void {
  deps.ipc.handle(htmlPreviewChannel, async (event, input) => {
    if (event.sender.isDestroyed() || !deps.isAllowedSender(event)) return { ok: false, message: "This window cannot preview HTML" };
    const parsed = htmlPreviewRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This HTML is empty or too large to preview" };
    return { ok: true, url: deps.frames.register(buildHtmlPreview(parsed.data.html)) };
  });
  return () => deps.ipc.removeHandler(htmlPreviewChannel);
}
