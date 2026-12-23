import { useState, type FormEvent } from "react";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { useOrgAction } from "@/hooks/useOrgAction";
import type { CreateOrgFormProps } from "@/types/org.types";

export function CreateOrgForm({ client, onCreated, onCancel }: CreateOrgFormProps) {
  const { busy, error, perform } = useOrgAction();
  const [name, setName] = useState("");
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void perform(async (signal) => {
      const { org } = await client.run({ kind: "create-org", input: { name: name.trim() } }, signal);
      onCreated(org.id);
    });
  };
  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">Organisation name
        <input className="input" autoFocus value={name} maxLength={ORG_LIMITS.orgNameMaxLength} disabled={busy} onChange={(event) => setName(event.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="modal-actions">
        {onCancel && <button type="button" className="button" disabled={busy} onClick={onCancel}>Cancel</button>}
        <button type="submit" className="button primary" disabled={busy || name.trim() === ""}>Create organisation</button>
      </div>
    </form>
  );
}
