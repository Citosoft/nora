import { useState, type FormEvent } from "react";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { memberDisplayName } from "@shared/org-server/memberPresentation";
import { approverLabel, connectorDisplayName, POLICY_ACTION_LABELS, roleApproverLabel } from "@shared/org-server/policyPresentation";
import { ORG_ROLES } from "@shared/org-server/roles";
import type { OrgPolicyAction } from "@shared/types/org-server/policies.types";
import { Modal } from "@/components/Modal";
import { SelectField } from "@/components/SelectField";
import { approverChoice, draftFromRule, ruleFromDraft } from "@/logic/policyRules";
import type { ApproverChoice, RuleDialogProps, RuleDraft } from "@/types/governance.types";
import type { SelectOption } from "@/types/ui.types";

const CONNECTORS: readonly SelectOption<string>[] = ["*", ...CONNECTOR_GALLERY.map((entry) => entry.id)].map((value) => ({ value, label: connectorDisplayName(value) }));
const ACTIONS: readonly SelectOption<OrgPolicyAction>[] = [
  { value: "require-approval", label: POLICY_ACTION_LABELS["require-approval"], description: "Pauses until the approver answers." },
  { value: "block", label: POLICY_ACTION_LABELS.block, description: "Never runs." },
  { value: "allow", label: POLICY_ACTION_LABELS.allow, description: "Runs, unless a stricter rule also matches." }
];

/** Adds the current value when it is not listed, such as a custom connector or someone who has left. */
const including = <V extends string>(options: readonly SelectOption<V>[], value: V, label: string): readonly SelectOption<V>[] =>
  options.some((option) => option.value === value) ? options : [...options, { value, label }];

export function RuleDialog({ rule, members, busy, error, onSave, onClose }: RuleDialogProps) {
  const [draft, setDraft] = useState<RuleDraft>(() => draftFromRule(rule));
  const set = (change: Partial<RuleDraft>): void => setDraft((current) => ({ ...current, ...change }));
  const approvers = including<ApproverChoice>([
    ...ORG_ROLES.map((role) => ({ value: approverChoice({ kind: "role", role }), label: roleApproverLabel(role) })),
    ...members.map((member) => ({ value: approverChoice({ kind: "user", userId: member.userId }), label: memberDisplayName(member) }))
  ], draft.approver, approverLabel(rule?.approver, members));
  const submit = (event: FormEvent): void => { event.preventDefault(); onSave(ruleFromDraft(draft, rule?.id)); };

  return (
    <Modal title={rule ? "Edit rule" : "Add rule"} description="Applies to every bot, chat and routine used with this organisation." onClose={() => { if (!busy) onClose(); }}>
      <form className="stack" onSubmit={submit}>
        <div className="field-row">
          <div className="field"><span aria-hidden="true">Connector</span>
            <SelectField label="Connector" value={draft.connector} options={including(CONNECTORS, draft.connector, draft.connector)} disabled={busy} onChange={(connector) => set({ connector })} />
          </div>
          <label className="field">Tools
            <input className="input" value={draft.toolPattern} maxLength={ORG_LIMITS.policyPatternMaxLength} disabled={busy} autoComplete="off" spellCheck={false} placeholder="*send*" onChange={(event) => set({ toolPattern: event.target.value })} />
            <small>Use * for any text. A single * covers every tool.</small>
          </label>
        </div>
        <div className="field-row">
          <div className="field"><span aria-hidden="true">Action</span><SelectField label="Action" value={draft.action} options={ACTIONS} disabled={busy} onChange={(action) => set({ action })} /></div>
          {draft.action === "require-approval" && (
            <div className="field"><span aria-hidden="true">Approver</span><SelectField label="Approver" value={draft.approver} options={approvers} disabled={busy} onChange={(approver) => set({ approver })} /></div>
          )}
        </div>
        <label className="field">Reason (optional)
          <input className="input" value={draft.reason} maxLength={ORG_LIMITS.policyReasonMaxLength} disabled={busy} onChange={(event) => set({ reason: event.target.value })} />
          <small>Shown to teammates and approvers.</small>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy || draft.toolPattern.trim() === ""}>{rule ? "Save rule" : "Add rule"}</button>
        </div>
      </form>
    </Modal>
  );
}
