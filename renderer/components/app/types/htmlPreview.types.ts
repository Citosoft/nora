export type HtmlPreviewState =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "unavailable"; message: string };
export interface HtmlBlockProps { source: string; }
export interface HtmlPreviewFrameProps { source: string; }
