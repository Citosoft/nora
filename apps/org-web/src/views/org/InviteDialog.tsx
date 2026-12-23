import { Check, Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { INVITE_EXPIRY_OPTIONS, INVITE_ROLES, inviteRequestFromDraft } from "@shared/org-server/inviteDraft";
import { buildInviteLink } from "@shared/org-server/inviteLinks";
import { ORG_ROLE_META } from "@shared/org-server/memberPresentation";
import type { InviteDraft, InviteRole } from "@shared/types/org-server/inviteDraft.types";
import { Modal } from "@/components/Modal";
import { SelectField } from "@/components/SelectField";
import { useCopy } from "@/hooks/useCopy";
import { useOrgAction } from "@/hooks/useOrgAction";
import type { InviteDialogProps } from "@/types/org.types";
import type { SelectOption } from "@/types/ui.types";

const EXPIRY_OPTIONS: readonly SelectOption<string>[] = INVITE_EXPIRY_OPTIONS.map(({ hours, label }) => ({ value: String(hours), label }));
/** Admin invites are only offered to one named person. */
const roleOptions = (mode: InviteDraft["mode"]): readonly SelectOption<InviteRole>[] => INVITE_ROLES[mode].map((value) => {
  const meta = ORG_ROLE_META.find((entry) => entry.value === value);
  return { value, label: meta?.label ?? value, ...(meta ? { description: meta.description } : {}) };
});

function CreatedLink({ link, onAnother, onClose }: { readonly link: string; readonly onAnother: () => void; readonly onClose: () => void }) {
  const { status, copy } = useCopy();
  return (
    <div className="stack">
      <div className="copy-field">
        <input className="input" readOnly autoFocus aria-label="Invite link" value={link} onFocus={(event) => event.target.select()} />
        <button type="button" className="button primary" onClick={() => copy(link)}>
          {status === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{status === "copied" ? "Copied" : "Copy link"}
        </button>
      </div>
      {status === "failed" && <p className="error" role="alert">The link could not be copied. Select it and copy it yourself.</p>}
      <div className="modal-actions">
        <button type="button" className="button" onClick={onAnother}>Create another</button>
        <button type="button" className="button" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

export function InviteDialog({ client, orgId, onCreated, onClose }: InviteDialogProps) {
  const { busy, error, setError, perform } = useOrgAction();
  const [mode, setMode] = useState<InviteDraft["mode"]>("email");
  const [role, setRole] = useState<InviteRole>("member");
  const [email, setEmail] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  const [maxUses, setMaxUses] = useState("10");
  const [expiry, setExpiry] = useState(String(24 * 7));
  const [link, setLink] = useState<string | null>(null);

  const chooseMode = (next: InviteDraft["mode"]): void => {
    setMode(next);
    setError(null);
    if (!INVITE_ROLES[next].includes(role)) setRole("member");
  };
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const expiresInHours = Number(expiry);
    const draft = inviteRequestFromDraft(mode === "email" ? { mode, role, expiresInHours, email } : { mode, role, expiresInHours, emailDomain, maxUses });
    if (!draft.ok) { setError(draft.message); return; }
    const created = await perform(async (signal) => {
      const { code } = await client.run({ kind: "create-invite", orgId, input: draft.input }, signal);
      setLink(buildInviteLink({ server: client.origin, orgId, code }));
    });
    if (created) onCreated();
  };

  if (link !== null) {
    return (
      <Modal title="Invite link ready" description={`Send it ${mode === "email" ? `to ${email.trim()}` : "to the people you want to add"}. Nora does not email it, and it is shown only once.`} onClose={onClose}>
        <CreatedLink link={link} onAnother={() => { setLink(null); setEmail(""); }} onClose={onClose} />
      </Modal>
    );
  }
  return (
    <Modal title="Invite people" onClose={() => { if (!busy) onClose(); }}>
      <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="segmented" disabled={busy}>
          <legend className="visually-hidden">Who is this invite for?</legend>
          <label><input type="radio" name="invite-mode" checked={mode === "email"} onChange={() => chooseMode("email")} />One person</label>
          <label><input type="radio" name="invite-mode" checked={mode === "link"} onChange={() => chooseMode("link")} />Several people</label>
        </fieldset>
        {mode === "email"
          ? <label className="field">Email address
              <input className="input" type="email" value={email} disabled={busy} autoComplete="off" onChange={(event) => setEmail(event.target.value)} />
              <small>Only this address can use the link.</small>
            </label>
          : <div className="field-row">
              <label className="field">Email domain
                <input className="input" value={emailDomain} disabled={busy} autoComplete="off" placeholder="acme.com" onChange={(event) => setEmailDomain(event.target.value)} />
                <small>Leave blank to allow anyone.</small>
              </label>
              <label className="field">People who can join
                <input className="input" type="number" min={1} max={ORG_LIMITS.inviteMaxUses} value={maxUses} disabled={busy} onChange={(event) => setMaxUses(event.target.value)} />
              </label>
            </div>}
        <div className="field-row">
          <div className="field"><span aria-hidden="true">Role</span><SelectField label="Role" value={role} options={roleOptions(mode)} disabled={busy} onChange={setRole} /></div>
          <div className="field"><span aria-hidden="true">Link expires after</span><SelectField label="Link expires after" value={expiry} options={EXPIRY_OPTIONS} disabled={busy} onChange={setExpiry} /></div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy}>Create invite link</button>
        </div>
      </form>
    </Modal>
  );
}
