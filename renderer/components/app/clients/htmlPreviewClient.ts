import type { HtmlPreviewBridge } from "@shared/types/conversation/htmlPreview.types";

export const htmlPreviewClient: HtmlPreviewBridge = {
  open: (input) => window.nora.htmlPreviews.open(input)
};
