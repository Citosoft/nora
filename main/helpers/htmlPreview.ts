import type { McpAppResource } from "@main/types/execution/mcpApp.types";
import { HTML_PREVIEW_SIZE_MESSAGE } from "@shared/conversations/htmlPreview";

/** Public library and font hosts that generated pages commonly load from. Requests to anywhere else are refused. */
const LIBRARY_ORIGINS = ["https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://unpkg.com", "https://cdn.tailwindcss.com",
  "https://fonts.googleapis.com", "https://fonts.gstatic.com"];

const REPORT_SIZE = `<script>(() => {
  const send = () => parent.postMessage({ type: ${JSON.stringify(HTML_PREVIEW_SIZE_MESSAGE)}, height: document.documentElement.getBoundingClientRect().height }, "*");
  new ResizeObserver(send).observe(document.documentElement);
  send();
})();</script>`;

const FRAGMENT_HEAD = `<!doctype html><meta charset="utf-8"><style>body { margin: 16px; font: 14px/1.5 system-ui, sans-serif; }</style>`;

/** An agent's HTML as an isolated page: scripts run, but it cannot send requests or submit forms. Fragments get a plain page around them. */
export function buildHtmlPreview(html: string): McpAppResource {
  const page = /<!doctype\s+html|<html[\s>]/i.test(html) ? html : `${FRAGMENT_HEAD}${html}`;
  return {
    // Appended, because anything before the doctype would switch the page to quirks mode.
    html: `${page}\n${REPORT_SIZE}`,
    csp: { connectDomains: [], resourceDomains: LIBRARY_ORIGINS, frameDomains: [], baseUriDomains: [] },
    permissions: {}
  };
}
