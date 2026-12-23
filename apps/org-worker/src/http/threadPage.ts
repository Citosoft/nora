import type { ThreadPageInput } from "../types/handoffPage.types";
import { escapeHtml, handoffActions, handoffPageResponse } from "./handoffPage";

/**
 * Public landing page for shared thread links (`<server>/thread/<orgId>/<threadId>`). Deliberately reveals NO thread
 * title, messages, or org details; it hands off to the signed-in Nora app via `nora://thread/<orgId>/<threadId>`.
 */
export function threadPageResponse({ serverName, appLink, downloadUrl, valid }: ThreadPageInput): Response {
  return handoffPageResponse({
    title: valid ? "Open shared thread in Nora" : "Invalid thread link", serverName, found: valid,
    body: valid
      ? `<h1>Open shared thread in Nora</h1>
       <p>Open Nora to view the thread history and reply alongside your team.</p>
       ${handoffActions(appLink)}
       <p class="muted">Don't have Nora yet? <a href="${escapeHtml(downloadUrl)}">Download it</a>, sign in to your organisation, then open this link again.</p>`
      : `<h1>This thread link isn't valid</h1><p>Check that you copied the complete link, or open your Nora Inbox directly.</p>`
  });
}
