import { htmlPreviewChannel, htmlPreviewReplySchema } from "@shared/conversations/htmlPreview";
import type { HtmlPreviewBridge } from "@shared/types/conversation/htmlPreview.types";
import { invokeIpc } from "./invokeIpc";

export function createHtmlPreviewBridge(): HtmlPreviewBridge {
  return {
    async open(input) {
      const reply = htmlPreviewReplySchema.safeParse(await invokeIpc(htmlPreviewChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for the HTML preview");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.url;
    }
  };
}
