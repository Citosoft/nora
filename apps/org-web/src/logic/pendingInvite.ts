import { inviteLinkSchema } from "@shared/org-server/organizations";
import { WEB_ADMIN_JOIN_PATH } from "@shared/org-server/webAdmin";
import type { PendingInvite } from "@/types/invite.types";

const KEY = "nora-admin:pending-invite";
const pendingInviteSchema = inviteLinkSchema.omit({ server: true });

/** Used when the browser refuses storage; it lasts until sign-in leaves the page. */
let inMemory: PendingInvite | null = null;

export function inviteFromPath(pathname: string): PendingInvite | null {
  if (!pathname.startsWith(`${WEB_ADMIN_JOIN_PATH}/`)) return null;
  const [orgId, code, ...rest] = pathname.slice(WEB_ADMIN_JOIN_PATH.length + 1).split("/");
  const parsed = pendingInviteSchema.safeParse({ orgId, code });
  return parsed.success && rest.length === 0 ? parsed.data : null;
}

/** Moves an invite from the address into this tab's storage, where it survives signing in with another site. */
export function capturePendingInvite(): void {
  const { pathname } = window.location;
  if (!pathname.startsWith(`${WEB_ADMIN_JOIN_PATH}/`)) return;
  clearPendingInvite();
  const invite = inviteFromPath(pathname);
  if (invite !== null) {
    inMemory = invite;
    try { sessionStorage.setItem(KEY, JSON.stringify(invite)); } catch { /* `inMemory` still has it. */ }
  }
  window.history.replaceState(null, "", WEB_ADMIN_JOIN_PATH);
}

export function readPendingInvite(): PendingInvite | null {
  if (inMemory !== null) return inMemory;
  try {
    const parsed = pendingInviteSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearPendingInvite(): void {
  inMemory = null;
  try { sessionStorage.removeItem(KEY); } catch { return; }
}
