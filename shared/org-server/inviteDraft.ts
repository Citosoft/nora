import type { InviteDraft, InviteDraftResult, InviteRole } from "@shared/types/org-server/inviteDraft.types";
import { ORG_LIMITS } from "./constants";
import { emailDomainSchema, inviteEmailSchema } from "./organizations";

/** Admin invites must name one person, so shared links cannot grant that role. */
export const INVITE_ROLES: Readonly<Record<InviteDraft["mode"], readonly InviteRole[]>> = {
  email: ["member", "builder", "admin"],
  link: ["member", "builder"]
};

export const INVITE_EXPIRY_OPTIONS: readonly { readonly hours: number; readonly label: string }[] = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 24 * 30, label: "30 days" }
];

/** Checks an invite form and turns it into a request, or explains what to fix. The server checks the same rules. */
export function inviteRequestFromDraft(draft: InviteDraft): InviteDraftResult {
  const { role, expiresInHours } = draft;
  if (draft.mode === "email") {
    const email = inviteEmailSchema.safeParse(draft.email);
    if (!email.success) return { ok: false, message: "Enter a valid email address such as alex@acme.com." };
    return { ok: true, input: { role, email: email.data, emailDomain: null, expiresInHours, maxUses: 1 } };
  }
  if (!INVITE_ROLES.link.includes(role)) return { ok: false, message: "Admin invites must be locked to a specific email address." };
  const domain = draft.emailDomain.trim() ? emailDomainSchema.safeParse(draft.emailDomain) : null;
  if (domain?.success === false) return { ok: false, message: "Enter a valid email domain such as acme.com, or leave it blank." };
  const maxUses = Number(draft.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > ORG_LIMITS.inviteMaxUses) {
    return { ok: false, message: `Max uses must be between 1 and ${ORG_LIMITS.inviteMaxUses}.` };
  }
  return { ok: true, input: { role, email: null, emailDomain: domain?.data ?? null, expiresInHours, maxUses } };
}
