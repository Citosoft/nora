import { roleAllows } from "@shared/org-server/roles";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { SettingsSection } from "@/components/SettingsSection";
import { Skeleton } from "@/components/Skeleton";
import { Switch } from "@/components/Switch";
import { useToaster } from "@/context/toasts";
import { useOrgPolicy } from "@/hooks/useOrgPolicy";
import { isReadOnly } from "@/logic/restriction";
import { policyUpdate } from "@shared/org-server/policyChanges";
import type { OrgPageProps } from "@/types/org.types";
import { RulesSection } from "./RulesSection";
import { WebhookSection } from "./WebhookSection";

export function GovernancePage({ client, detail }: OrgPageProps) {
  const { org, you, members } = detail;
  const canManage = roleAllows(you.role, "policy.manage");
  const canEdit = canManage && !isReadOnly(detail);
  const { notify } = useToaster();
  const controls = useOrgPolicy(client, org.id);
  const { state, reload, busy, error, change } = controls;

  const showNames = async (named: boolean): Promise<void> => {
    if (await change((latest) => ({ ...policyUpdate(latest), usageMemberView: named ? "named" : "anonymous" }))) notify(named ? "Usage now shows names" : "Usage now shows team totals only");
  };

  return (
    <>
      <PageHeader title="Governance" description={canManage ? `What AI can do with connected apps across ${org.name}.` : `The rules that apply to you in ${org.name}. Owners and admins can change them.`} />
      {state.status === "loading" && <Skeleton label="Loading governance settings" />}
      {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
      {state.status === "ready" && (
        <>
          {error && <p className="error banner" role="alert">{error}</p>}
          <RulesSection policy={state.value} members={members} canManage={canEdit} controls={controls} />
          {canEdit && <WebhookSection policy={state.value} controls={controls} />}
          <SettingsSection title="AI usage by name" description="Whether owners and admins can see each person’s AI usage. Every member can see this setting.">
            {canEdit
              ? <Switch label="Show each member’s usage by name" checked={state.value.usageMemberView === "named"} disabled={busy} onChange={(named) => void showNames(named)} />
              : <p>{state.value.usageMemberView === "named" ? "Owners and admins see usage for each person." : "Owners and admins see team totals only."}</p>}
          </SettingsSection>
        </>
      )}
    </>
  );
}
