import { buildApprovalWebLink } from "@shared/org-server/approvalLinks";
import { isSafeWebhookUrl } from "@shared/org-server/policies";
import type { ApprovalWebhookNotification } from "../types/core.types";

const WEBHOOK_TIMEOUT_MS = 5_000;

function buildWebhookPayload(notification: ApprovalWebhookNotification, reviewUrl: string): Record<string, unknown> {
  const host = (() => {
    try { return new URL(notification.url).hostname.toLowerCase(); } catch { return ""; }
  })();
  const summaryLine = `*${notification.title}* requested by ${notification.requestedBy} in ${notification.orgName}`;

  // Slack Incoming Webhooks
  if (host === "hooks.slack.com" || host.endsWith(".hooks.slack.com")) {
    return {
      text: `Approval requested in ${notification.orgName}: ${notification.title} (${reviewUrl})`,
      blocks: [
        { type: "section", text: { type: "mrkdwn", text: `${summaryLine}\nReview the full request and respond in Nora.` } },
        {
          type: "actions",
          elements: [
            { type: "button", text: { type: "plain_text", text: "Review in Nora" }, url: reviewUrl, style: "primary" }
          ]
        }
      ]
    };
  }

  // Microsoft Teams / Power Automate webhooks
  if (host.endsWith(".webhook.office.com") || host.endsWith(".logic.azure.com")) {
    return {
      "@type": "MessageCard",
      "@context": "http://schema.org/extensions",
      summary: `Approval requested: ${notification.title}`,
      themeColor: "1D1C1A",
      title: `Approval requested in ${notification.orgName}`,
      text: `**${notification.title}** — requested by ${notification.requestedBy}. Open Nora to review and respond.`,
      potentialAction: [
        { "@type": "OpenUri", name: "Review in Nora", targets: [{ os: "default", uri: reviewUrl }] }
      ]
    };
  }

  // Generic JSON webhook (Zapier, Make, custom endpoints)
  return {
    event: "approval.requested",
    orgId: notification.orgId,
    orgName: notification.orgName,
    approvalId: notification.approvalId,
    title: notification.title,
    requestedBy: notification.requestedBy,
    reviewUrl
  };
}

/**
 * Dispatches an approval notification to an org's configured Slack/Teams/generic webhook.
 * Enforces HTTPS + non-private destination + `redirect: "error"` to block SSRF, and never throws to callers.
 */
export async function dispatchApprovalWebhook(
  notification: ApprovalWebhookNotification,
  publicOrigin: string,
  fetchFn: typeof fetch = fetch
): Promise<void> {
  if (!isSafeWebhookUrl(notification.url)) return;
  const reviewUrl = buildApprovalWebLink({
    server: publicOrigin,
    orgId: notification.orgId,
    approvalId: notification.approvalId
  });
  const body = JSON.stringify(buildWebhookPayload(notification, reviewUrl));
  try {
    await fetchFn(notification.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Nora-Org-Webhook/1.0" },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS)
    });
  } catch {
    // Best-effort notification; never block or fail approval creation if an external webhook is unreachable.
  }
}
