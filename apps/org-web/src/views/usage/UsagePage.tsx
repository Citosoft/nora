import { Download } from "lucide-react";
import { useCallback, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { USAGE_RANGE_OPTIONS, usageDayPoints } from "@shared/org-server/usageInsights";
import type { UsageRangeDays } from "@shared/types/org-server/usageInsights.types";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { useLoad } from "@/hooks/useLoad";
import { downloadText } from "@/logic/downloadFile";
import { usageCsv, usagePeriodQueries } from "@/logic/usageReport";
import type { OrgPageProps } from "@/types/org.types";
import type { UsagePeriods } from "@/types/usage.types";
import { UsageReport } from "./UsageReport";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Usage could not be loaded.").message;

export function UsagePage({ client, detail }: OrgPageProps) {
  const { org, you } = detail;
  const [days, setDays] = useState<UsageRangeDays>(30);
  const load = useCallback(async (signal: AbortSignal): Promise<{ readonly days: UsageRangeDays; readonly periods: UsagePeriods }> => {
    const queries = usagePeriodQueries(days, Date.now());
    const [current, previous] = await Promise.all([
      client.run({ kind: "usage-summary", orgId: org.id, query: queries.current }, signal),
      client.run({ kind: "usage-summary", orgId: org.id, query: queries.previous }, signal)
    ]);
    return { days, periods: { current, previous } };
  }, [client, org.id, days]);
  const { state, reload } = useLoad(load, failureMessage);
  const seesEveryone = you.permissions.includes("usage.view");

  const exportCsv = (): void => {
    if (state.status !== "ready") return;
    const { current } = state.value.periods;
    downloadText(`nora-usage-${current.from}-to-${current.to}.csv`, "text/csv", usageCsv(usageDayPoints(current), current.scope === "org"));
  };

  return (
    <>
      <PageHeader title="Usage" description={seesEveryone ? `How ${org.name} is using AI, from turns finished in members’ Nora apps.` : `Your own AI use in ${org.name}.`}
        actions={<>
          <fieldset className="segmented">
            <legend className="visually-hidden">Time range</legend>
            {USAGE_RANGE_OPTIONS.map((option) => <label key={option}><input type="radio" name="usage-range" checked={days === option} onChange={() => setDays(option)} />{option} days</label>)}
          </fieldset>
          <button type="button" className="button" disabled={state.status !== "ready"} onClick={exportCsv}><Download size={16} aria-hidden="true" />Export CSV</button>
        </>} />
      {state.status === "loading" && <Skeleton label="Loading usage" />}
      {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
      {state.status === "ready" && <UsageReport periods={state.value.periods} days={state.value.days} orgName={org.name} />}
    </>
  );
}
