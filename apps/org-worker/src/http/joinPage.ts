import { INVITE_PROBLEM_MESSAGES, INVITE_ROLE_PHRASES } from "@shared/org-server/invitePresentation";
import type { JoinPageInput } from "../types/handoffPage.types";
import { escapeHtml, handoffActions, handoffPageResponse } from "./handoffPage";

/** The page an invite link opens in a browser. */
export function joinPageResponse(input: JoinPageInput): Response {
  const { preview, serverName } = input;
  if (preview.status !== "valid") {
    return handoffPageResponse({
      title: "Nora invite", serverName, found: false,
      body: `<h1>This invite can't be used</h1><p>${INVITE_PROBLEM_MESSAGES[preview.status]}</p>`
    });
  }
  return handoffPageResponse({
    title: `Join ${preview.orgName} on Nora`, serverName, found: true,
    body: `<h1>Join <strong>${escapeHtml(preview.orgName)}</strong> on Nora</h1>
       <p>You've been invited to join as ${INVITE_ROLE_PHRASES[preview.role]}.</p>
       ${handoffActions(input.appLink, input.browserPath)}
       <p class="muted">Don't have Nora yet? <a href="${escapeHtml(input.downloadUrl)}">Download it</a>, then open this link again.</p>`
  });
}
