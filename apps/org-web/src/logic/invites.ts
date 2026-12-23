import type { Invite } from "@shared/types/org-server/organizations.types";

/** Whether someone could still join with this invite. */
export function isInviteOpen(invite: Invite, now: number): boolean {
  return !invite.revoked && invite.uses < invite.maxUses && Date.parse(invite.expiresAt) > now;
}

export function inviteAudience(invite: Invite): string {
  if (invite.email) return invite.email;
  return invite.emailDomain ? `Anyone at ${invite.emailDomain}` : "Anyone with the link";
}
