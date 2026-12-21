export interface ApprovePageInput {
  readonly serverName: string;
  readonly appLink: string;
  readonly downloadUrl: string;
  readonly valid: boolean;
}

/**
 * Public landing page for approval links shared to Slack, Teams, or email.
 * Deliberately reveals NO confidential approval message or org details to unauthenticated browsers;
 * it simply hands off to the authenticated Nora app via `nora://approve/<orgId>/<approvalId>`.
 */
export function approvePageResponse(input: ApprovePageInput): Response {
  const title = input.valid ? "Review approval in Nora" : "Invalid approval link";
  const body = input.valid
    ? `<h1>Review approval in Nora</h1>
       <p>Open Nora to inspect the full request, read any attached documents, and approve or reject it.</p>
       <p><a class="button" href="${escapeHtml(input.appLink)}">Open in Nora</a></p>
       <p class="muted">Don't have Nora yet? <a href="${escapeHtml(input.downloadUrl)}">Download it</a>, sign in to your organisation, then open this link again.</p>`
    : `<h1>This approval link isn't valid</h1><p>Check that you copied the complete link, or open your Nora Inbox directly.</p>`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f6f5f2; color: #1d1c1a; margin: 0;
    display: grid; place-items: center; min-height: 100vh; }
  main { background: #fff; border-radius: 16px; padding: 40px; max-width: 420px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.08); }
  h1 { font-size: 1.4rem; font-weight: 500; margin: 0 0 12px; }
  p { line-height: 1.5; }
  .button { display: inline-block; background: #1d1c1a; color: #fff; padding: 10px 20px; border-radius: 10px; text-decoration: none; }
  .button:focus-visible { outline: 3px solid #7aa7ff; outline-offset: 2px; }
  .muted, footer { color: #6b6863; font-size: 0.9rem; }
  footer { margin-top: 24px; }
</style>
</head>
<body>
<main>
${body}
<footer>${escapeHtml(input.serverName)}</footer>
</main>
</body>
</html>`;
  return new Response(html, {
    status: input.valid ? 200 : 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY"
    }
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
