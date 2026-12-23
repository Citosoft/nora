import { useState } from "react";
import { BarChart3, Bell, Plus, Shield, Trash2 } from "lucide-react";
import { useOrgGovernance } from "@/components/app/hooks/useOrgGovernance";
import { approverLabel, connectorDisplayName, newPolicyRuleId, POLICY_ACTION_LABELS, POLICY_RULE_PRESETS, roleApproverLabel, samePolicyRule } from "@shared/org-server/policyPresentation";
import { SettingsCard, SettingsCardRow, SettingsSwitch } from "../settingsUi";
import type { OrgGovernancePanelProps } from "@/components/app/types/organizations.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { isSafeWebhookUrl } from "@shared/org-server/policies";
import { policyUpdate, withoutRule, withRule } from "@shared/org-server/policyChanges";
import { ORG_ROLES, roleAllows } from "@shared/org-server/roles";
import type { OrgPolicyAction, OrgPolicyRule, PolicyChange } from "@shared/types/org-server/policies.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";

export function OrgGovernancePanel({ selected, detail }: OrgGovernancePanelProps) {
  const canManage = roleAllows(detail.you.role, "policy.manage");
  const { policy, saving, error, setError, change } = useOrgGovernance(selected);
  /** Null shows the saved address. */
  const [webhookDraft, setWebhookDraft] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [newConnector, setNewConnector] = useState("*");
  const [newToolPattern, setNewToolPattern] = useState("");
  const [newAction, setNewAction] = useState<OrgPolicyAction>("require-approval");
  const [newRole, setNewRole] = useState<OrgRole>("admin");
  const [newReason, setNewReason] = useState("");

  const save = async (build: PolicyChange, notice: string): Promise<boolean> => {
    setSavedNotice(null);
    const saved = await change(build);
    if (saved) setSavedNotice(notice);
    return saved;
  };

  const addRule = async (): Promise<void> => {
    const toolPattern = newToolPattern.trim();
    if (!toolPattern) return;
    const rule: OrgPolicyRule = {
      id: newPolicyRuleId(),
      connector: newConnector,
      toolPattern,
      action: newAction,
      ...(newAction === "require-approval" ? { approver: { kind: "role", role: newRole } } : {}),
      ...(newReason.trim() ? { reason: newReason.trim() } : {})
    };
    if (!await save((latest) => withRule(latest, rule), "Rule added.")) return;
    setNewToolPattern("");
    setNewReason("");
  };

  if (policy === null) {
    return error
      ? <p role="alert" className="py-6 text-sm text-destructive">{error}</p>
      : <div className="py-6 text-sm text-muted-foreground">Loading governance policies…</div>;
  }

  const { rules, approvalWebhook, usageMemberView } = policy;
  const webhookUrl = webhookDraft ?? approvalWebhook?.url ?? "";
  const saveWebhook = async (): Promise<void> => {
    const url = webhookUrl.trim();
    if (url && !isSafeWebhookUrl(url)) {
      setSavedNotice(null);
      setError("Webhook URL must be a public https:// URL (for example a Slack or Microsoft Teams incoming webhook).");
      return;
    }
    // A first address turns notifications on; changing it later keeps the switch as it was.
    const saved = await save((latest) => ({ ...policyUpdate(latest), approvalWebhook: url ? { url, enabled: latest.approvalWebhook?.enabled ?? true } : null }), url ? "Webhook saved." : "Webhook removed.");
    if (saved) setWebhookDraft(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <Shield className="size-3.5" aria-hidden="true" />
          <span>Connector policies</span>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Control which connector actions bots and agents can run across {selected.org.name}. Actions set to{" "}
          <strong className="font-medium text-foreground">Require approval</strong> pause automatically and route to an approver’s Inbox — even in regular chats or routines outside a workflow.
        </p>

        <SettingsCard label="Connector policy rules">
          {rules.length === 0 ? (
            <div className="px-5 py-5 text-sm text-muted-foreground">
              No connector policy rules are active yet.
            </div>
          ) : (
            rules.map((rule) => (
              <SettingsCardRow
                key={rule.id}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[11px] font-normal">{connectorDisplayName(rule.connector)}</Badge>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{rule.toolPattern}</code>
                    <Badge variant={rule.action === "block" ? "destructive" : rule.action === "require-approval" ? "warning" : "secondary"} className="text-[11px]">
                      {POLICY_ACTION_LABELS[rule.action]}
                    </Badge>
                    {rule.action === "require-approval" ? (
                      <span className="text-xs font-normal text-muted-foreground">
                        {approverLabel(rule.approver, detail.members)}
                      </span>
                    ) : null}
                  </span>
                }
                description={rule.reason || undefined}
                control={canManage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    aria-label={`Remove rule for ${rule.connector} ${rule.toolPattern}`}
                    disabled={saving}
                    onClick={() => void save((latest) => withoutRule(latest, rule.id), "Rule removed.")}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              />
            ))
          )}
        </SettingsCard>

        {canManage ? (
          <div className="space-y-3 rounded-xl border border-border/70 bg-card p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted-foreground">Quick presets:</span>
              {POLICY_RULE_PRESETS.map((preset) => (
                <Button key={preset.label} type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={saving || rules.some((entry) => samePolicyRule(entry, preset.rule))} onClick={() => void save((latest) => withRule(latest, { id: newPolicyRuleId(), ...preset.rule }), "Rule added.")}>
                  <Plus className="size-3" aria-hidden="true" />
                  {preset.label}
                </Button>
              ))}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <Select aria-label="Connector" value={newConnector} onChange={(event) => setNewConnector(event.target.value)}>
                <option value="*">Any connector (*)</option>
                {CONNECTOR_GALLERY.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.name}</option>
                ))}
              </Select>
              <Input
                aria-label="Tool pattern"
                value={newToolPattern}
                onChange={(event) => setNewToolPattern(event.target.value)}
                placeholder="Tool pattern (e.g. send_*, *delete*, *)"
              />
              <Select
                aria-label="Policy action"
                value={newAction}
                onChange={(event) => setNewAction(event.target.value as OrgPolicyAction)}
              >
                <option value="require-approval">Require approval</option>
                <option value="block">Block</option>
                <option value="allow">Allow</option>
              </Select>
              {newAction === "require-approval" ? (
                <Select
                  aria-label="Approver role"
                  value={newRole}
                  onChange={(event) => setNewRole(event.target.value as OrgRole)}
                >
                  {ORG_ROLES.map((role) => (
                    <option key={role} value={role}>{roleApproverLabel(role)}</option>
                  ))}
                </Select>
              ) : (
                <div />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Policy reason (optional)"
                value={newReason}
                onChange={(event) => setNewReason(event.target.value)}
                placeholder="Optional reason shown to teammates and approvers"
                className="flex-1"
              />
              <Button type="button" variant="outline" size="sm" disabled={saving || !newToolPattern.trim()} onClick={() => void addRule()}>
                <Plus className="size-3.5" aria-hidden="true" />
                Add rule
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {canManage ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Bell className="size-3.5" aria-hidden="true" />
            <span>Approval notifications (Slack / Teams)</span>
          </div>
          <SettingsCard label="Approval webhook">
            <SettingsCardRow
              title="Notify a channel when an approval is requested"
              description="Posts a compact notification with a Review in Nora link to your Slack, Microsoft Teams, or custom HTTPS webhook. Confidential request bodies and attached files stay inside Nora."
              control={
                <SettingsSwitch
                  accessibleName="Enable approval webhook notifications"
                  checked={approvalWebhook?.enabled ?? false}
                  disabled={saving || approvalWebhook === null}
                  onChange={(enabled) => void save((latest) => ({ ...policyUpdate(latest), approvalWebhook: latest.approvalWebhook && { ...latest.approvalWebhook, enabled } }), enabled ? "Notifications turned on." : "Notifications turned off.")}
                />
              }
            />
            <div className="flex items-center gap-2 border-t border-border/60 px-5 py-3.5">
              <Input
                type="url"
                aria-label="Incoming webhook URL"
                value={webhookUrl}
                className="flex-1"
                onChange={(event) => setWebhookDraft(event.target.value)}
                placeholder="https://hooks.slack.com/services/… or Microsoft Teams webhook URL"
              />
              <Button type="button" variant="outline" size="sm" disabled={saving || webhookUrl.trim() === (approvalWebhook?.url ?? "")} onClick={() => void saveWebhook()}>Save address</Button>
            </div>
          </SettingsCard>
        </div>
      ) : null}

      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <BarChart3 className="size-3.5" aria-hidden="true" />
          <span>AI usage insights</span>
        </div>
        <SettingsCard label="AI usage insights">
          <SettingsCardRow
            title="Show each member's usage by name"
            description={usageMemberView === "named"
              ? "Owners and admins see AI usage per person in Insights. Every member can see this setting."
              : "Owners and admins see team totals only, never per person. Every member can see this setting."}
            control={
              <SettingsSwitch
                accessibleName="Show each member's AI usage by name"
                checked={usageMemberView === "named"}
                disabled={!canManage || saving}
                onChange={(named) => void save((latest) => ({ ...policyUpdate(latest), usageMemberView: named ? "named" : "anonymous" }), "Usage setting saved.")}
              />
            }
          />
        </SettingsCard>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {savedNotice ? <p role="status" className="text-sm text-muted-foreground">{savedNotice}</p> : null}
    </div>
  );
}
