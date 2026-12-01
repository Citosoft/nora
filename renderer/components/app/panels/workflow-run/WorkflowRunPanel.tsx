import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useForgeWorkflowRunDetail } from "@/components/app/hooks/useForgeWorkflowRunDetail";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { pickDefaultForgeWorkflowJobId } from "@/components/app/logic/forgeWorkflowRunUi";
import { ForgeDetailHeader } from "@/components/app/panels/forge-detail/ForgeDetailHeader";
import type { WorkflowRunPanelProps } from "@/components/app/types/forge-items/workflowRun.types";
import { Button } from "@/components/ui/button";
import { WorkflowRunDocumentHeader } from "./WorkflowRunDocumentHeader";
import { WorkflowRunJobList } from "./WorkflowRunJobList";
import { WorkflowRunJobSteps } from "./WorkflowRunJobSteps";

/** v2 CI run page (GitHub Actions run or GitLab pipeline): detail chrome, document header, jobs beside the selected job's steps. */
export function WorkflowRunPanel({ projectId, runId, repoFullName, provider, onOpenUrl }: WorkflowRunPanelProps) {
  const { detail, loading, errorMessage, nowMs, reload } = useForgeWorkflowRunDetail(projectId, runId);
  const { openTool } = useWorkspaceNavigation();
  const [chosenJobId, setChosenJobId] = useState<string | null>(null);

  const jobs = detail?.jobs ?? [];
  const selectedJob = jobs.find((job) => job.id === chosenJobId) ?? jobs.find((job) => job.id === pickDefaultForgeWorkflowJobId(jobs)) ?? null;
  const backLabel = provider === "gitlab" ? "Merge requests" : "Pull requests";

  return (
    <section aria-label={detail ? `CI run ${detail.name}` : "CI run"} className="flex h-full min-h-0 flex-col bg-background">
      <ForgeDetailHeader
        backLabel={backLabel}
        repoLabel={repoFullName ?? (provider === "gitlab" ? "Pipeline" : "Workflow run")}
        provider={provider}
        webUrl={detail?.webUrl ?? null}
        loading={loading}
        onBack={() => openTool(projectId, "merge-requests")}
        onRefresh={reload}
        onOpenUrl={onOpenUrl}
      />

      {!detail ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-8">
          {loading ? (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
              <span>Loading run…</span>
            </div>
          ) : (
            <div className="max-w-md space-y-3 text-center">
              <p role="alert" className="text-sm text-destructive">{errorMessage ?? "Unable to load this run."}</p>
              <Button type="button" variant="outline" size="sm" onClick={reload}>Try again</Button>
            </div>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl space-y-8 px-5 py-7 sm:px-8 sm:py-9">
            {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
            <WorkflowRunDocumentHeader detail={detail} provider={provider} nowMs={nowMs} />

            {jobs.length && selectedJob ? (
              <div className="grid gap-x-10 gap-y-8 md:grid-cols-[15rem_minmax(0,1fr)] md:items-start">
                <div className="md:sticky md:top-0">
                  <WorkflowRunJobList jobs={jobs} selectedJobId={selectedJob.id} nowMs={nowMs} onSelect={setChosenJobId} />
                </div>
                <WorkflowRunJobSteps
                  key={selectedJob.id}
                  projectId={projectId}
                  job={selectedJob}
                  provider={provider}
                  nowMs={nowMs}
                  onOpenUrl={onOpenUrl}
                />
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border/60 px-6 py-12 text-center text-sm text-muted-foreground">
                No jobs recorded for this run yet.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
