import type { SDKAssistantMessageError } from "@anthropic-ai/claude-agent-sdk";
import type { ClaudeRequestFailure } from "@main/types/execution/claude.types";

export const claudeProviderFailure: ClaudeRequestFailure = { code: "provider", message: "Claude could not complete this turn", noticeOnly: false };
export const claudeUsageFailure: ClaudeRequestFailure = { code: "usage-limit", message: "Claude usage limit reached", noticeOnly: false };

/**
 * What a failed Claude request means for the user, or null when Claude's own text says enough. Only an expired or missing
 * login is `authentication`, which offers sign-in: signing in to the same account again fixes none of the others.
 */
export function claudeRequestFailure(error: SDKAssistantMessageError | undefined): ClaudeRequestFailure | null {
  switch (error) {
    case "authentication_failed": return { code: "authentication", message: "Sign in to the configured Claude account", noticeOnly: true };
    case "oauth_org_not_allowed": return { code: "provider", noticeOnly: true,
      message: "Your organization doesn’t allow this Claude sign-in. Ask its admin for access, or sign in with a different account in Settings → Providers." };
    // Claude's text for these two carries the reason and the page to visit, so it stays as the reply.
    case "account_on_hold": return { code: "provider", noticeOnly: false,
      message: "This Claude account is on hold. See Claude’s message for how to appeal, or sign in with a different account in Settings → Providers." };
    case "verification_required": return { code: "provider", noticeOnly: false,
      message: "Claude needs you to verify this account before it can answer. Follow Claude’s message, then send yours again." };
    case "cloud_credential_error": return { code: "provider", noticeOnly: false,
      message: "Claude could not use your cloud provider’s credentials. Refresh them on this computer, then send your message again." };
    case "rate_limit": case "billing_error": return claudeUsageFailure;
    default: return null;
  }
}
