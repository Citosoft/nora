import type { ApprovePageInput } from "../types/handoffPage.types";
import { escapeHtml, handoffActions, handoffPageResponse } from "./handoffPage";

/**
 * Public landing page for approval links shared to Slack, Teams, or email. Deliberately reveals NO confidential
 * approval message or org details; the visitor signs in, in Nora or the browser, to see the request.
 */
export function approvePageResponse({ serverName, appLink, browserPath, downloadUrl, valid }: ApprovePageInput): Response {
  return handoffPageResponse({
    title: valid ? "Review approval in Nora" : "Invalid approval link", serverName, found: valid,
    body: valid
      ? `<h1>Review approval in Nora</h1>
       <p>${browserPath === null ? "Open Nora" : "Open Nora, or sign in here,"} to inspect the full request, read any attached documents, and approve or reject it.</p>
       ${handoffActions(appLink, browserPath)}
       <p class="muted">Don't have Nora yet? <a href="${escapeHtml(downloadUrl)}">Download it</a>, sign in to your organisation, then open this link again.</p>`
      : `<h1>This approval link isn't valid</h1><p>Check that you copied the complete link, or open your Nora Inbox directly.</p>`
  });
}
