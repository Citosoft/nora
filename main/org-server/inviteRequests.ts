import { INVITE_APP_LINK_PREFIX } from "@shared/org-server/constants";
import { parseInviteLink } from "@shared/org-server/inviteLinks";
import type { OrganizationService } from "@main/types/org-server/service.types";

/**
 * Only `nora://join` links are taken from the OS (web invite links are pasted in the app instead). They can arrive (from `open-url` or the command line) before the organisations service starts; the latest
 * one is held until it does, then handed over as the pending invite.
 */
export function createInviteLinkRequests(onOpened: () => void) {
  let service: Pick<OrganizationService, "openInvite"> | null = null;
  let early: string | null = null;
  return {
    /** Returns true when the value is an invite link, so the caller can stop treating it as anything else. */
    enqueue(value: string): boolean {
      if (!value.startsWith(`${INVITE_APP_LINK_PREFIX}/`) || !parseInviteLink(value)) return false;
      if (service) service.openInvite(value); else early = value;
      onOpened();
      return true;
    },
    attach(next: Pick<OrganizationService, "openInvite">): void {
      service = next;
      if (early !== null) { next.openInvite(early); early = null; }
    }
  };
}
