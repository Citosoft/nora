import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { JoinPageInput } from "../types/joinPage.types";

const ROLE_LABELS: Readonly<Record<OrgRole, string>> = { owner: "an owner", admin: "an admin", builder: "a builder", member: "a member" };

const STATUS_MESSAGES = {
  expired: "This invite has expired. Ask the person who sent it for a new one.",
  revoked: "This invite has been withdrawn. Ask the person who sent it for a new one.",
  "used-up": "This invite has already been used as many times as allowed. Ask for a new one.",
  invalid: "This invite link isn't valid. Check you copied the whole link."
} as const;

/**
 * The page an invite link opens in a browser. It runs no scripts: "Open in Nora" is a plain `nora://` link, and the
 * page is never cached, framed or sent as a referrer, because its URL contains the invite code.
 */
export function joinPageResponse(input: JoinPageInput): Response {
  const { preview } = input;
  const valid = preview.status === "valid";
  const title = valid ? `Join ${preview.orgName} on Nora` : "Nora invite";
  const body = valid
    ? `<h1>Join <strong>${escapeHtml(preview.orgName)}</strong> on Nora</h1>
       <p>You've been invited to join as ${ROLE_LABELS[preview.role]}.</p>
       <p><a class="button" href="${escapeHtml(input.appLink)}">Open in Nora</a></p>
       <p class="muted">Don't have Nora yet? <a href="${escapeHtml(input.downloadUrl)}">Download it</a>, then open this link again.</p>`
    : `<h1>This invite can't be used</h1><p>${STATUS_MESSAGES[preview.status]}</p>`;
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
    status: valid ? 200 : 404,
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
