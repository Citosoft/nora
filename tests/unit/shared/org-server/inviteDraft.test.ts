import assert from "node:assert/strict";
import test from "node:test";
import { inviteRequestFromDraft } from "@shared/org-server/inviteDraft";
import { createInviteRequestSchema } from "@shared/org-server/organizations";
import type { InviteDraft } from "@shared/types/org-server/inviteDraft.types";

const email: InviteDraft = { mode: "email", role: "admin", expiresInHours: 24, email: " Alex@Acme.com " };
const link: InviteDraft = { mode: "link", role: "member", expiresInHours: 24, emailDomain: "", maxUses: "10" };

test("valid drafts become requests the server accepts", () => {
  for (const [draft, expected] of [
    [email, { role: "admin", email: "alex@acme.com", emailDomain: null, expiresInHours: 24, maxUses: 1 }],
    [link, { role: "member", email: null, emailDomain: null, expiresInHours: 24, maxUses: 10 }],
    [{ ...link, emailDomain: "Acme.com" }, { role: "member", email: null, emailDomain: "acme.com", expiresInHours: 24, maxUses: 10 }]
  ] as const) {
    const result = inviteRequestFromDraft(draft);
    assert.ok(result.ok);
    assert.deepEqual(result.input, expected);
    assert.ok(createInviteRequestSchema.safeParse(result.input).success);
  }
});

test("invalid drafts explain what to fix", () => {
  const message = (draft: InviteDraft) => { const result = inviteRequestFromDraft(draft); return result.ok ? null : result.message; };
  assert.match(message({ ...email, email: "alex" }) ?? "", /valid email address/);
  assert.match(message({ ...link, role: "admin" }) ?? "", /locked to a specific email/);
  assert.match(message({ ...link, emailDomain: "not a domain" }) ?? "", /valid email domain/);
  for (const maxUses of ["", "0", "2.5", "10x", "501"]) assert.match(message({ ...link, maxUses }) ?? "", /between 1 and 500/);
});
