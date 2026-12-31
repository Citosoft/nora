const HOSTED_FRAME_HOST = /^app-[a-f0-9]{32}$/;

function isHostedFrameUrl(value: string, scheme: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === `${scheme}:` && HOSTED_FRAME_HOST.test(url.host);
}

/**
 * A Content-Security-Policy does not stop a page from navigating its own frame, which would show another site inside
 * a thread and carry data out in the address. Hosted pages may therefore only be replaced by another hosted page.
 */
export function isBlockedHostedFrameNavigation(from: string, to: string, scheme: string): boolean {
  return isHostedFrameUrl(from, scheme) && !isHostedFrameUrl(to, scheme);
}
