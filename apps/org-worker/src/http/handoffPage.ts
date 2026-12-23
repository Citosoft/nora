import type { HandoffPage } from "../types/handoffPage.types";

/**
 * The frame every shared-link page uses. Pages run no scripts and are never cached, framed or sent as a referrer,
 * because their URLs can carry an invite code.
 */
export function handoffPageResponse(page: HandoffPage): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(page.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f6f5f2; color: #1d1c1a; margin: 0;
    display: grid; place-items: center; min-height: 100vh; }
  main { background: #fff; border-radius: 16px; padding: 40px; max-width: 420px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.08); }
  h1 { font-size: 1.4rem; font-weight: 500; margin: 0 0 12px; }
  p { line-height: 1.5; }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .button { display: inline-block; background: #1d1c1a; color: #fff; padding: 10px 20px; border: 1px solid #1d1c1a; border-radius: 10px; text-decoration: none; }
  .button.secondary { background: #fff; color: #1d1c1a; border-color: #cfccc6; }
  .button:focus-visible { outline: 3px solid #7aa7ff; outline-offset: 2px; }
  .muted, footer { color: #6b6863; font-size: 0.9rem; }
  footer { margin-top: 24px; }
</style>
</head>
<body>
<main>
${page.body}
<footer>${escapeHtml(page.serverName)}</footer>
</main>
</body>
</html>`;
  return new Response(html, {
    status: page.found ? 200 : 404,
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

/** "Open in Nora", plus the browser when this server has a web admin. */
export function handoffActions(appLink: string, browserPath: string | null = null): string {
  const browser = browserPath === null ? "" : `<a class="button secondary" href="${escapeHtml(browserPath)}">Continue in browser</a>`;
  return `<p class="actions"><a class="button" href="${escapeHtml(appLink)}">Open in Nora</a>${browser}</p>`;
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
