import { useCallback, type ComponentType } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { useLoad } from "@/hooks/useLoad";
import { PAGE_LABELS } from "@/logic/orgPages";
import type { OrgPageProps, OrgViewProps } from "@/types/org.types";
import type { OrgPageId } from "@/types/route.types";
import { ActivityPage } from "../activity/ActivityPage";
import { ApprovalsPage } from "../approvals/ApprovalsPage";
import { BillingPage } from "../billing/BillingPage";
import { GovernancePage } from "../governance/GovernancePage";
import { LibraryPage } from "../library/LibraryPage";
import { UsagePage } from "../usage/UsagePage";
import { InvitesPage } from "./InvitesPage";
import { MembersPage } from "./MembersPage";
import { RestrictionBanner } from "./RestrictionBanner";
import { SettingsPage } from "./SettingsPage";

const PAGE_VIEWS: Readonly<Record<OrgPageId, ComponentType<OrgPageProps>>> = { members: MembersPage, invites: InvitesPage, approvals: ApprovalsPage, library: LibraryPage, usage: UsagePage, activity: ActivityPage, governance: GovernancePage, billing: BillingPage, settings: SettingsPage };
const failureMessage = (error: unknown): string => orgServerFailure(error, "This organisation could not be loaded.").message;

export function OrgView({ client, orgId, page, itemId, navigate, onChanged, onLeft }: OrgViewProps) {
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "org-detail", orgId }, signal), [client, orgId]);
  const { state, reload } = useLoad(load, failureMessage);
  const onOrgChanged = useCallback(() => { reload(); onChanged(); }, [reload, onChanged]);
  if (state.status === "loading") return <><PageHeader title={PAGE_LABELS[page]} description="Loading…" /><Skeleton label="Loading organisation" /></>;
  if (state.status === "failed") return <LoadFailure message={state.message} onRetry={reload} />;
  const View = PAGE_VIEWS[page];
  return (
    <>
      {/* The billing page says all this itself. */}
      {page !== "billing" && <RestrictionBanner detail={state.value} navigate={navigate} />}
      <View client={client} detail={state.value} itemId={itemId} navigate={navigate} onChanged={onOrgChanged} onLeft={onLeft} />
    </>
  );
}
