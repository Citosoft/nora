export const ACCOUNT_SCHEME = "nora-account";
export const DEV_ACCOUNT_SCHEME = "nora-account-dev";

export function accountOrigin(scheme: string = ACCOUNT_SCHEME): string {
  return `${scheme}://renderer`;
}

export const ACCOUNT_ORIGIN = accountOrigin(ACCOUNT_SCHEME);

/**
 * Packaged non-dev builds own `nora-account://`; development launches use `nora-account-dev://`
 * so macOS dev (`Nora Development.app`, where `app.isPackaged === true` and `NORA_DEV_WATCH === "1"`)
 * can complete OAuth sign-in without hijacking the installed app's callbacks.
 */
export function resolveAccountScheme(isPackaged: boolean, env: NodeJS.ProcessEnv = process.env): string {
  return isPackaged && env.NORA_DEV_WATCH !== "1" ? ACCOUNT_SCHEME : DEV_ACCOUNT_SCHEME;
}

/** Serve only built renderer assets; workspace files and runtime configuration stay behind IPC. */
export function accountAssetPath(url: string, scheme: string = ACCOUNT_SCHEME): string | null {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== `${scheme}:` || parsed.host !== "renderer" || parsed.username || parsed.password) return null;
  switch (parsed.pathname) {
    case "/": return "index.html";
    case "/bundle.js": return "bundle.js";
    case "/bundle.css": return "bundle.css";
    case "/styles.css": return "styles.css";
    case "/icon.svg": return "icon.svg";
    case "/icon.png": return "icon.png";
    case "/icon-256.png": return "icon-256.png";
    case "/THIRD_PARTY_NOTICES.md": return "THIRD_PARTY_NOTICES.md";
    default: return /^\/(fonts\/[a-zA-Z0-9-]+\.woff2|(product|brand)-icons\/[a-zA-Z0-9][a-zA-Z0-9.-]*\.(svg|png))$/.test(parsed.pathname) ? parsed.pathname.slice(1) : null;
  }
}
