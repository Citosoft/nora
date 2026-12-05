/**
 * Sentinel a bot returns during a quiet heartbeat/routine check-in when nothing requires the user's attention.
 * Matches the standard HEARTBEAT.md convention so periodic checks don't spam direct chats.
 */
export const HEARTBEAT_OK_TOKEN = "HEARTBEAT_OK";
const QUIET_ACK_MAX_CHARS = 180;

/**
 * True when a reply signals "nothing actionable to report" — either the exact token
 * (with optional markdown/punctuation wrapping) or a short acknowledgment prefixed/suffixed with `HEARTBEAT_OK`.
 */
export function isHeartbeatOkReply(text: string | null | undefined): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const stripped = trimmed.replace(/^[`*_\s]+|[`*_\s.!:]+$/g, "");
  if (stripped === HEARTBEAT_OK_TOKEN) return true;
  if (trimmed.length <= QUIET_ACK_MAX_CHARS) {
    if (stripped.startsWith(HEARTBEAT_OK_TOKEN) && /^[\s—–\-:.,;()]/.test(stripped.slice(HEARTBEAT_OK_TOKEN.length))) return true;
    if (stripped.endsWith(HEARTBEAT_OK_TOKEN) && /[\s—–\-:.,;()]$/.test(stripped.slice(0, -HEARTBEAT_OK_TOKEN.length))) return true;
  }
  return false;
}

/** Guidance appended to routine runs that support silent `HEARTBEAT_OK` responses. */
export function heartbeatQuietGuidance(heartbeatChecklist: string | null): string {
  const parts = [
    `If nothing needs the user's attention or action right now, reply with exactly ${HEARTBEAT_OK_TOKEN} and nothing else so Nora keeps the chat quiet.`
  ];
  if (heartbeatChecklist?.trim()) {
    parts.push(`Follow your HEARTBEAT.md checklist:\n${heartbeatChecklist.trim()}`);
  }
  return parts.join("\n\n");
}
