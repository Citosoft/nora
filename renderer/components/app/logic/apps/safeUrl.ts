/**
 * Safe URL validation for app builder links, Markdown anchors, images, and openUrl actions.
 * Rejects javascript:, file:, data: (for links), and malformed values so row data cannot trigger unsafe navigation.
 */
export function safeExternalUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) return trimmed;
  return null;
}

/** Converts a bare email address or mailto: string into a safe mailto: URL. */
export function safeMailtoUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^mailto:/i.test(trimmed)) return safeExternalUrl(trimmed);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return null;
}

/** Only web and inline images render; a file path or script URL from a row is ignored rather than fetched. */
export function safeImageUrl(value: string): string | null {
  const trimmed = value.trim();
  return /^(https?:\/\/|data:image\/)/i.test(trimmed) ? trimmed : null;
}

/** Short human-readable label for a URL in compact cells (strips protocol and trailing slash). */
export function displayLinkLabel(url: string): string {
  const trimmed = url.trim();
  if (/^mailto:/i.test(trimmed)) return trimmed.slice(7);
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return trimmed;
  }
}
