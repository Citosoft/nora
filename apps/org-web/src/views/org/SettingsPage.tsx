import { useState, type FormEvent } from "react";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/PageHeader";
import { SettingsSection } from "@/components/SettingsSection";
import { useToaster } from "@/context/toasts";
import { useCopy } from "@/hooks/useCopy";
import { useOrgAction } from "@/hooks/useOrgAction";
import { formatDate } from "@/logic/dates";
import { isReadOnly } from "@/logic/restriction";
import type { OrgPageProps } from "@/types/org.types";

export function SettingsPage({ client, detail, onChanged, onLeft }: OrgPageProps) {
  const { org } = detail;
  const { notify } = useToaster();
  const { status: copyStatus, copy } = useCopy();
  const renaming = useOrgAction();
  const deleting = useOrgAction();
  const [name, setName] = useState(org.name);
  const [confirming, setConfirming] = useState(false);
  const [typedName, setTypedName] = useState("");
  const nextName = name.trim();

  const rename = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!await renaming.perform(async (signal) => { await client.run({ kind: "rename-org", orgId: org.id, input: { name: nextName } }, signal); })) return;
    notify("Organisation renamed");
    onChanged();
  };
  const remove = async (): Promise<void> => {
    if (await deleting.perform(async (signal) => { await client.run({ kind: "delete-org", orgId: org.id }, signal); })) onLeft();
  };
  const close = (): void => { setConfirming(false); setTypedName(""); deleting.setError(null); };

  return (
    <>
      <PageHeader title="Settings" description={`${org.name} was created on ${formatDate(org.createdAt)}.`} />
      <SettingsSection title="Name" description="Shown to every member and on invite links.">
        <form className="stack" onSubmit={(event) => void rename(event)}>
          <div className="copy-field">
            <input className="input" aria-label="Organisation name" value={name} maxLength={ORG_LIMITS.orgNameMaxLength} disabled={renaming.busy || isReadOnly(detail)} onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="button" disabled={renaming.busy || nextName === "" || nextName === org.name}>Save name</button>
          </div>
          {renaming.error && <p className="error" role="alert">{renaming.error}</p>}
        </form>
      </SettingsSection>
      <SettingsSection title="Organisation ID" description="Quote this when you contact support.">
        <div className="copy-field">
          <input className="input" readOnly aria-label="Organisation ID" value={org.id} onFocus={(event) => event.target.select()} />
          <button type="button" className="button" onClick={() => copy(org.id)}>{copyStatus === "copied" ? "Copied" : "Copy ID"}</button>
        </div>
      </SettingsSection>
      <SettingsSection title="Delete organisation" description="Removes every member and deletes the shared library, approvals, activity and usage. This cannot be undone.">
        <button type="button" className="button danger-outline" onClick={() => setConfirming(true)}>Delete organisation</button>
      </SettingsSection>
      {confirming && (
        <ConfirmDialog title={`Delete ${org.name}?`} description="Everyone loses access straight away. This cannot be undone." confirmLabel="Delete organisation"
          busy={deleting.busy} error={deleting.error} confirmDisabled={typedName.trim() !== org.name} onConfirm={() => void remove()} onClose={close}>
          <label className="field">Type “{org.name}” to confirm
            <input className="input" autoComplete="off" value={typedName} disabled={deleting.busy} onChange={(event) => setTypedName(event.target.value)} />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
