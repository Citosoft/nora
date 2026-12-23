import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { ACTIVITY_CATEGORIES } from "@shared/org-server/activity";
import { ACTIVITY_CATEGORY_LABELS } from "@shared/org-server/activityPresentation";
import { memberDisplayName } from "@shared/org-server/memberPresentation";
import type { ActivityCategory, ActivityFilter } from "@shared/types/org-server/activity.types";
import { EmptyState } from "@/components/EmptyState";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { SelectField } from "@/components/SelectField";
import { Skeleton } from "@/components/Skeleton";
import { useToaster } from "@/context/toasts";
import { useActivityFeed } from "@/hooks/useActivityFeed";
import { useOrgAction } from "@/hooks/useOrgAction";
import { ACTIVITY_EXPORT_MAX, activityCsv, collectActivity } from "@/logic/activityFeed";
import { localDayKey } from "@/logic/dates";
import { downloadText } from "@/logic/downloadFile";
import type { OrgPageProps } from "@/types/org.types";
import type { SelectOption } from "@/types/ui.types";
import { ActivityTable } from "./ActivityTable";

const ANY = "any";
const CATEGORY_OPTIONS: readonly SelectOption<ActivityCategory | typeof ANY>[] = [
  { value: ANY, label: "All activity" }, ...ACTIVITY_CATEGORIES.map((value) => ({ value, label: ACTIVITY_CATEGORY_LABELS[value] }))];

export function ActivityPage({ client, detail }: OrgPageProps) {
  const { org, members } = detail;
  const { notify } = useToaster();
  const [category, setCategory] = useState<ActivityCategory | typeof ANY>(ANY);
  const [memberId, setMemberId] = useState<string>(ANY);
  const filter = useMemo<ActivityFilter>(() => ({ ...(category === ANY ? {} : { category }), ...(memberId === ANY ? {} : { memberId }) }), [category, memberId]);
  const { state, reload, loadOlder, loadingOlder, olderError } = useActivityFeed(client, org.id, filter);
  const exporting = useOrgAction();
  const memberOptions = useMemo<readonly SelectOption<string>[]>(() => [{ value: ANY, label: "Everyone" },
    ...members.map((member) => ({ value: member.userId, label: memberDisplayName(member) })).sort((left, right) => left.label.localeCompare(right.label))], [members]);
  const filtered = category !== ANY || memberId !== ANY;
  const clearFilters = (): void => { setCategory(ANY); setMemberId(ANY); };

  const exportCsv = (): void => void exporting.perform(async (signal) => {
    const { events, truncated } = await collectActivity(client, org.id, filter, signal);
    downloadText(`nora-activity-${localDayKey(new Date().toISOString())}.csv`, "text/csv", activityCsv(events, members));
    if (truncated) notify(`Exported the newest ${ACTIVITY_EXPORT_MAX.toLocaleString()} events. Older ones were left out.`);
  });

  return (
    <>
      <PageHeader title="Activity" description={`Who changed what in ${org.name}. Chats and files are never recorded here.`}
        actions={<button type="button" className="button" disabled={exporting.busy || state.status !== "ready" || state.value.length === 0} onClick={exportCsv}>
          <Download size={16} aria-hidden="true" />{exporting.busy ? "Exporting…" : "Export CSV"}
        </button>} />
      {exporting.error && <p className="error banner" role="alert">{exporting.error}</p>}
      <div className="data-table">
        <div className="table-tools">
          <SelectField label="Type of activity" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
          <SelectField label="Person" value={memberId} options={memberOptions} onChange={setMemberId} />
        </div>
        {state.status === "loading" && <Skeleton label="Loading activity" />}
        {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
        {state.status === "ready" && (
          <div className="table-frame">
            {state.value.length > 0 ? <ActivityTable events={state.value} members={members} />
              : filtered ? <EmptyState title="No matching activity" description="Nothing recorded fits these filters." action={<button type="button" className="button" onClick={clearFilters}>Clear filters</button>} />
              : <EmptyState title="No activity yet" description="Membership, invites, library and approval changes appear here." />}
          </div>
        )}
        {olderError && <p className="error" role="alert">{olderError}</p>}
        {loadOlder && <button type="button" className="button load-older" disabled={loadingOlder} onClick={loadOlder}>{loadingOlder ? "Loading…" : "Load older activity"}</button>}
      </div>
    </>
  );
}
