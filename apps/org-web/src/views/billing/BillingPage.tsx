import { ExternalLink } from "lucide-react";
import { useCallback, useEffect } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { FactList } from "@/components/FactList";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { SettingsSection } from "@/components/SettingsSection";
import { Skeleton } from "@/components/Skeleton";
import { useToaster } from "@/context/toasts";
import { useCheckoutReturn } from "@/hooks/useCheckoutReturn";
import { useLoad } from "@/hooks/useLoad";
import { useOrgAction } from "@/hooks/useOrgAction";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { billingSummary } from "@/logic/billing";
import type { BillingActionId } from "@/types/billing.types";
import type { OrgPageProps } from "@/types/org.types";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Billing could not be loaded.").message;

export function BillingPage({ client, detail, onChanged }: OrgPageProps) {
  const orgId = detail.org.id;
  const { notify } = useToaster();
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "get-billing", orgId }, signal), [client, orgId]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, perform } = useOrgAction();
  useRefreshOnReturn(reload);
  const subscribed = state.status === "ready" && state.value.state === "active";
  const confirming = useCheckoutReturn(subscribed, useCallback(() => notify("Subscription started"), [notify]));

  // Opening this page checks what is owed, so what the other pages say about it may have just changed.
  const outdated = state.status === "ready" && (state.value.readOnlyFrom === null) !== (detail.restriction === undefined);
  useEffect(() => { if (outdated) onChanged(); }, [outdated, onChanged]);

  const open = async (id: BillingActionId): Promise<void> => {
    await perform(async (signal) => {
      const { url } = await client.run({ kind: id === "subscribe" ? "open-checkout" : "open-billing-portal", orgId }, signal);
      window.location.assign(url);
    });
  };

  const header = <PageHeader title="Billing" description={`What ${detail.org.name} pays for Nora Cloud. Only owners can see this page.`} />;
  if (state.status === "loading") return <>{header}<Skeleton label="Loading billing" rows={3} /></>;
  if (state.status === "failed") return <>{header}<LoadFailure message={state.message} onRetry={reload} /></>;

  const summary = billingSummary(state.value, new Date());
  const { action } = summary;
  return (
    <>
      {header}
      {error && <p className="error banner" role="alert">{error}</p>}
      <SettingsSection title="Subscription" description={confirming ? "Stripe is confirming your payment. This usually takes a few seconds." : summary.detail}>
        <div className="stack">
          <p><span className={summary.urgent ? "badge block" : "badge"} role={summary.urgent ? "alert" : undefined}>{confirming ? "Confirming payment" : summary.status}</span></p>
          {summary.facts.length > 0 && <FactList facts={summary.facts} />}
          {confirming
            ? <div><button type="button" className="button" onClick={reload}>Check again</button></div>
            : action && <div><button type="button" className="button primary" disabled={busy} onClick={() => void open(action.id)}>{action.label}<ExternalLink size={14} aria-hidden="true" /></button></div>}
        </div>
      </SettingsSection>
      {summary.hasHistory && (
        <SettingsSection title="Payment details and invoices" description="Change your card or billing address, download invoices, or cancel. Opens Stripe, which handles our payments.">
          <button type="button" className="button" disabled={busy} onClick={() => void open("manage")}>Manage billing<ExternalLink size={14} aria-hidden="true" /></button>
        </SettingsSection>
      )}
      {(state.value.checkoutOpen || summary.hasHistory) && (
        <SettingsSection title="How billing works" description="What changes the amount you pay.">
          <ul className="plain-list">
            <li>Everyone in the organisation counts, whatever their role.</li>
            <li>When someone joins or leaves, the next bill is adjusted for the part of the month left.</li>
            <li>If a payment fails or a subscription ends, everything keeps working for 14 days. After that the organisation is read-only until it is paid. Nothing is deleted.</li>
            <li>If you cancel, the subscription runs to the end of the month you have paid for.</li>
            <li>Deleting the organisation cancels the subscription straight away.</li>
          </ul>
        </SettingsSection>
      )}
    </>
  );
}
