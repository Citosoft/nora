import { Plus } from "lucide-react";
import { useState } from "react";
import { approverLabel, connectorDisplayName, newPolicyRuleId, POLICY_ACTION_LABELS, POLICY_RULE_PRESETS, samePolicyRule } from "@shared/org-server/policyPresentation";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { RowMenu } from "@/components/RowMenu";
import { useToaster } from "@/context/toasts";
import { withoutRule, withRule } from "@shared/org-server/policyChanges";
import type { OpenRule, RulesSectionProps } from "@/types/governance.types";
import type { TableColumn } from "@/types/table.types";
import { RuleDialog } from "./RuleDialog";

export function RulesSection({ policy, members, canManage, controls }: RulesSectionProps) {
  const { busy, error, setError, change } = controls;
  const { notify } = useToaster();
  const [open, setOpen] = useState<OpenRule | null>(null);
  const show = (next: OpenRule | null): void => { setError(null); setOpen(next); };
  const save = async (rule: OrgPolicyRule, message: string): Promise<void> => {
    if (await change((latest) => withRule(latest, rule))) { show(null); notify(message); }
  };
  const remove = async (rule: OrgPolicyRule): Promise<void> => {
    if (await change((latest) => withoutRule(latest, rule.id))) { show(null); notify("Rule deleted"); }
  };

  const columns: readonly TableColumn<OrgPolicyRule>[] = [
    { id: "connector", header: "Connector", sortValue: (rule) => connectorDisplayName(rule.connector), render: (rule) => (
      <span className="two-lines rule"><strong>{connectorDisplayName(rule.connector)}</strong>{rule.reason && <small title={rule.reason}>{rule.reason}</small>}</span>
    ) },
    { id: "tools", header: "Tools", sortValue: (rule) => rule.toolPattern, render: (rule) => rule.toolPattern === "*" ? "Every tool" : <code>{rule.toolPattern}</code> },
    { id: "action", header: "Action", sortValue: (rule) => POLICY_ACTION_LABELS[rule.action], render: (rule) => <span className={`badge ${rule.action}`}>{POLICY_ACTION_LABELS[rule.action]}</span> },
    { id: "approver", header: "Approver", render: (rule) => rule.action === "require-approval" ? approverLabel(rule.approver, members) : <span className="none">None</span> }
  ];
  const presets = canManage ? POLICY_RULE_PRESETS.filter((preset) => !policy.rules.some((rule) => samePolicyRule(rule, preset.rule))) : [];

  return (
    <section className="page-section" aria-labelledby="rules-title">
      <header>
        <div><h2 id="rules-title">Connector rules</h2><p>When several rules match a tool, the strictest one applies. Tools without a rule run as normal.</p></div>
        {canManage && <button type="button" className="button primary" onClick={() => show({ kind: "edit", rule: null })}><Plus size={16} aria-hidden="true" />Add rule</button>}
      </header>
      <DataTable label="Connector rules" rows={policy.rules} rowKey={(rule) => rule.id} columns={columns} defaultSort={{ columnId: "connector", direction: "ascending" }}
        empty={<EmptyState title="No rules yet" description={canManage ? "Add a rule to block connector tools or have someone approve them first." : "Connector tools run without organisation approval."} />}
        {...(canManage ? { actions: (rule: OrgPolicyRule) => (
          <RowMenu label={`Actions for the ${connectorDisplayName(rule.connector)} ${rule.toolPattern} rule`} disabled={busy} items={[
            { label: "Edit rule", onSelect: () => show({ kind: "edit", rule }) },
            { label: "Delete rule", danger: true, onSelect: () => show({ kind: "delete", rule }) }
          ]} />
        ) } : {})} />
      {presets.length > 0 && (
        <div className="presets"><span>Common rules</span>
          {presets.map((preset) => <button key={preset.label} type="button" className="button" disabled={busy} onClick={() => void save({ id: newPolicyRuleId(), ...preset.rule }, "Rule added")}><Plus size={14} aria-hidden="true" />{preset.label}</button>)}
        </div>
      )}
      {open?.kind === "edit" && <RuleDialog rule={open.rule} members={members} busy={busy} error={error} onClose={() => show(null)} onSave={(rule) => void save(rule, open.rule ? "Rule saved" : "Rule added")} />}
      {open?.kind === "delete" && (
        <ConfirmDialog title="Delete this rule?" confirmLabel="Delete rule" busy={busy} error={error} onConfirm={() => void remove(open.rule)} onClose={() => show(null)}
          description={`${connectorDisplayName(open.rule.connector)} tools matching ${open.rule.toolPattern} will no longer be covered by it.`} />
      )}
    </section>
  );
}
