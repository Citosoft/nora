import { useCallback, useEffect, useState } from "react";
import { BarChart3, Bell, Plus, Shield, Trash2 } from "lucide-react";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { roleLabel } from "@/components/app/logic/organizations/orgSelection";
import { SettingsCard, SettingsCardRow, SettingsSwitch } from "../settingsUi";
import type { OrgGovernancePanelProps } from "@/components/app/types/organizations.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { DEFAULT_USAGE_MEMBER_VIEW, isSafeWebhookUrl } from "@shared/org-server/policies";
import { ORG_ROLES, roleAllows } from "@shared/org-server/roles";
import type { OrgPolicyAction, OrgPolicyConfig, OrgPolicyRule, UsageMemberView } from "@shared/types/org-server/policies.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";

const ACTION_LABELS: Readonly<Record<OrgPolicyAction, string>> = {
  "require-approval": "Require approval",
  block: "Block",
  allow: "Allow"
};

const PRESETS: readonly { readonly label: string; readonly rule: Omit<OrgPolicyRule, "id"> }[] = [
  {
    label: "Approve outgoing emails",
    rule: { connector: "gmail", toolPattern: "*send*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "External emails require admin sign-off." }
  },
  {
    label: "Approve destructive deletes",
    rule: { connector: "*", toolPattern: "*delete*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "Deleting records requires admin sign-off." }
  },
  {
    label: "Approve Slack posts",
    rule: { connector: "slack", toolPattern: "*post*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "Posting to Slack requires approval." }
  }
];

function connectorDisplayName(id: string): string {
  if (id === "*") return "Any connector";
  return CONNECTOR_GALLERY.find((entry) => entry.id === id)?.name ?? id;
}

function makeRuleId(): string {
  return `rule_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export function OrgGovernancePanel({ selected, detail }: OrgGovernancePanelProps) {
  const { run, subscribeEvents } = useOrganizationPorts();
  const canManage = roleAllows(detail.you.role, "policy.manage");

  const [rules, setRules] = useState<OrgPolicyRule[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [usageMemberView, setUsageMemberView] = useState<UsageMemberView>(DEFAULT_USAGE_MEMBER_VIEW);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [newConnector, setNewConnector] = useState("*");
  const [newToolPattern, setNewToolPattern] = useState("");
  const [newAction, setNewAction] = useState<OrgPolicyAction>("require-approval");
  const [newRole, setNewRole] = useState<OrgRole>("admin");
  const [newReason, setNewReason] = useState("");

  const applyPolicy = useCallback((policy: OrgPolicyConfig): void => {
    setRules([...policy.rules]);
    setWebhookUrl(policy.approvalWebhook?.url ?? "");
    setWebhookEnabled(policy.approvalWebhook?.enabled ?? false);
    setUsageMemberView(policy.usageMemberView);
    setDirty(false);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const outcome = await run(selected.server, { kind: "get-policy", orgId: selected.org.id });
    if (!outcome.ok) {
      setError(outcome.message);
      setLoading(false);
      return;
    }
    applyPolicy(outcome.value.policy);
    setLoading(false);
  }, [run, selected.server, selected.org.id, applyPolicy]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => subscribeEvents((event) => {
    if (event.server === selected.server && event.orgId === selected.org.id && event.event.type === "policy-changed") {
      void load();
    }
  }), [subscribeEvents, selected.server, selected.org.id, load]);

  const addRule = (): void => {
    const pattern = newToolPattern.trim();
    if (!pattern) return;
    const rule: OrgPolicyRule = {
      id: makeRuleId(),
      connector: newConnector,
      toolPattern: pattern,
      action: newAction,
      ...(newAction === "require-approval" ? { approver: { kind: "role", role: newRole } } : {}),
      ...(newReason.trim() ? { reason: newReason.trim() } : {})
    };
    setRules((current) => [...current, rule]);
    setNewToolPattern("");
    setNewReason("");
    setDirty(true);
    setSavedNotice(null);
  };

  const applyPreset = (preset: Omit<OrgPolicyRule, "id">): void => {
    if (rules.some((entry) => entry.connector === preset.connector && entry.toolPattern === preset.toolPattern && entry.action === preset.action)) {
      return;
    }
    setRules((current) => [...current, { id: makeRuleId(), ...preset }]);
    setDirty(true);
    setSavedNotice(null);
  };

  const removeRule = (id: string): void => {
    setRules((current) => current.filter((entry) => entry.id !== id));
    setDirty(true);
    setSavedNotice(null);
  };

  const save = async (): Promise<void> => {
    if (!canManage || saving) return;
    const trimmedUrl = webhookUrl.trim();
    if (trimmedUrl && !isSafeWebhookUrl(trimmedUrl)) {
      setError("Webhook URL must be a public https:// URL (for example a Slack or Microsoft Teams incoming webhook).");
      return;
    }
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    const outcome = await run(selected.server, {
      kind: "update-policy",
      orgId: selected.org.id,
      input: {
        rules,
        approvalWebhook: trimmedUrl ? { url: trimmedUrl, enabled: webhookEnabled } : null,
        usageMemberView
      }
    });
    setSaving(false);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    applyPolicy(outcome.value.policy);
    setSavedNotice("Governance settings saved and pushed to connected team members.");
  };

  if (loading) {
    return <div className="py-6 text-sm text-muted-foreground">Loading governance policies…</div>;
  }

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
                      {ACTION_LABELS[rule.action]}
                    </Badge>
                    {rule.action === "require-approval" ? (
                      <span className="text-xs font-normal text-muted-foreground">
                        by {rule.approver?.kind === "role" ? `${roleLabel(rule.approver.role)}+` : "Admin+"}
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
                    onClick={() => removeRule(rule.id)}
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
              {PRESETS.map((preset) => (
                <Button key={preset.label} type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => applyPreset(preset.rule)}>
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
                    <option key={role} value={role}>Any {roleLabel(role).toLowerCase()} or above</option>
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
              <Button type="button" variant="outline" size="sm" disabled={!newToolPattern.trim()} onClick={addRule}>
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
                  checked={webhookEnabled}
                  onChange={(next) => { setWebhookEnabled(next); setDirty(true); setSavedNotice(null); }}
                />
              }
            />
            <div className="border-t border-border/60 px-5 py-3.5">
              <Input
                type="url"
                aria-label="Incoming webhook URL"
                value={webhookUrl}
                onChange={(event) => { setWebhookUrl(event.target.value); setDirty(true); setSavedNotice(null); }}
                placeholder="https://hooks.slack.com/services/… or Microsoft Teams webhook URL"
              />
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
                disabled={!canManage}
                onChange={(next) => { setUsageMemberView(next ? "named" : "anonymous"); setDirty(true); setSavedNotice(null); }}
              />
            }
          />
        </SettingsCard>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {savedNotice ? <p role="status" className="text-sm text-muted-foreground">{savedNotice}</p> : null}

      {canManage ? (
        <div className="flex justify-end">
          <Button type="button" size="sm" disabled={saving || !dirty} onClick={() => void save()}>
            {saving ? "Saving…" : "Save governance settings"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
