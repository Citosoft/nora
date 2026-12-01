import {
  findCurrentProductionDeploymentId,
  formatVercelDeploymentFullDate,
  formatVercelDeploymentShortDate,
  formatVercelDeploymentState,
  formatVercelProjectCaption,
  getVercelDeploymentOpenUrl,
  isVercelDeploymentActive,
  resolveVercelDeploymentBadgeVariant
} from "@/components/app/logic/vercelDeploymentUi";
import { SidebarIconAction } from "@/components/app/panels/changes-panel/SidebarIconAction";
import { SidebarSectionHeader } from "@/components/app/panels/changes-panel/SidebarSectionHeader";
import type { VercelPanelProps } from "@/components/app/types/component.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { VercelDeploymentSummary } from "@shared/appTypes";
import {
  ExternalLink,
  GitBranch,
  Link2,
  LoaderCircle,
  RefreshCcw,
  RotateCw,
  Unplug
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function VercelMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M12 4 20 18H4L12 4Z" />
    </svg>
  );
}

function ActiveDeploymentBadge({ label }: { label: string }) {
  return (
    <Badge
      variant="warning"
      className="shrink-0 self-center px-1.5 py-0 text-[10px] capitalize"
      title={label}
      aria-label={label}
    >
      <span className="relative mr-1.5 inline-flex size-1.5 items-center justify-center">
        <span className="absolute inline-flex size-1.5 animate-ping rounded-full bg-amber-500/60 dark:bg-amber-300/70" />
        <span className="relative inline-flex size-1.5 rounded-full bg-amber-600 dark:bg-amber-300" />
      </span>
      {label}
    </Badge>
  );
}

function VercelDeploymentRow({
  deployment,
  projectName,
  isCurrentProduction,
  isRedeploying,
  onRedeploy,
  onOpenUrl
}: {
  deployment: VercelDeploymentSummary;
  projectName: string;
  isCurrentProduction: boolean;
  isRedeploying: boolean;
  onRedeploy: (deployment: VercelDeploymentSummary) => void;
  onOpenUrl: (url: string) => void;
}) {
  const stateLabel = formatVercelDeploymentState(deployment);
  const badgeVariant = resolveVercelDeploymentBadgeVariant(deployment);
  const isActive = isVercelDeploymentActive(deployment);
  const openUrl = getVercelDeploymentOpenUrl(deployment);
  const titleLabel = deployment.branch || projectName;
  const metadata = [
    deployment.target,
    deployment.creator,
    deployment.commitSha ? deployment.commitSha.slice(0, 7) : null,
    formatVercelDeploymentShortDate(deployment.createdAt)
  ].filter(Boolean).join(" · ");
  const tooltip = [
    titleLabel,
    [deployment.target, stateLabel, formatVercelDeploymentFullDate(deployment.createdAt)].filter(Boolean).join(" · "),
    [deployment.creator, deployment.commitSha?.slice(0, 7)].filter(Boolean).join(" · ")
  ].filter(Boolean).join("\n");

  return (
    <div
      className={cn(
        "group relative flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors",
        isRedeploying ? "bg-muted" : "hover:bg-muted"
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (openUrl) {
            onOpenUrl(openUrl);
          }
        }}
        disabled={!openUrl}
        title={tooltip}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          openUrl ? "cursor-pointer" : "cursor-default"
        )}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground">
          <VercelMark className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[11.5px] font-medium text-foreground">{titleLabel}</span>
            {isCurrentProduction ? (
              <Badge variant="default" className="shrink-0 px-1.5 py-0 text-[9.5px]">
                Current
              </Badge>
            ) : null}
          </span>
          {metadata ? (
            <span className="block truncate text-[10px] text-muted-foreground">{metadata}</span>
          ) : null}
        </span>
        {isActive ? (
          <ActiveDeploymentBadge label={stateLabel} />
        ) : (
          <Badge variant={badgeVariant} className="shrink-0 px-1.5 py-0 text-[10px] capitalize">
            {stateLabel}
          </Badge>
        )}
      </button>

      <span
        className={cn(
          "pointer-events-none absolute inset-y-0 right-1.5 flex items-center gap-0.5 bg-gradient-to-l from-muted from-70% to-transparent pl-8 transition-opacity",
          isRedeploying
            ? "pointer-events-auto opacity-100"
            : "opacity-0 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground hover:text-foreground"
          onClick={() => onRedeploy(deployment)}
          disabled={isRedeploying}
          tooltip={isRedeploying ? "Redeploying…" : "Redeploy"}
          aria-label={isRedeploying ? "Redeploying deployment" : "Redeploy deployment"}
        >
          {isRedeploying ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RotateCw className="size-3.5" aria-hidden="true" />
          )}
        </Button>
        {openUrl ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground hover:text-foreground"
            onClick={() => onOpenUrl(openUrl)}
            tooltip={deployment.url ? "Open deployment" : "Open deployment inspector"}
            aria-label={deployment.url ? "Open deployment" : "Open deployment inspector"}
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Button>
        ) : null}
      </span>
    </div>
  );
}

export function VercelPanel({
  isConnected,
  accountLabel,
  projects,
  deployments,
  linkedProject,
  suggestedProject,
  isLoadingProjects,
  isLoadingDeployments,
  redeployingDeploymentId,
  projectsErrorMessage,
  deploymentsErrorMessage,
  onRefreshProjects,
  onRefreshDeployments,
  onRedeployDeployment,
  onOpenUrl,
  onOpenSettings,
  onLinkProject,
  onUnlinkProject
}: VercelPanelProps) {
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const recentDeployments = useMemo(() => deployments.slice(0, 5), [deployments]);
  const currentProductionDeploymentId = useMemo(
    () => findCurrentProductionDeploymentId(deployments),
    [deployments]
  );
  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (linkedProject) {
      setSelectedProjectId(linkedProject.id);
      return;
    }
    if (suggestedProject) {
      setSelectedProjectId(suggestedProject.id);
      return;
    }
    setSelectedProjectId(projects[0]?.id || "");
  }, [linkedProject, suggestedProject, projects]);

  if (!isConnected) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 border-t border-border/50 px-6 py-8 text-center">
        <span className="grid size-9 place-items-center rounded-xl bg-muted/70 text-foreground">
          <VercelMark className="size-4" />
        </span>
        <div className="space-y-1">
          <p className="text-[11.5px] font-medium text-foreground">Vercel not connected</p>
          <p className="text-[10px] text-muted-foreground">
            Connect Vercel in Settings before loading project deployment data.
          </p>
        </div>
        <Button variant="outline" size="sm" className="h-7 px-3 text-xs" onClick={onOpenSettings}>
          Open settings
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-w-0 items-center gap-2 px-4 pb-2">
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-medium text-foreground">
            <VercelMark className="size-3.5 shrink-0" />
            <span className="truncate">{linkedProject ? linkedProject.name : "Vercel"}</span>
          </p>
          <p className="truncate text-[10px] text-muted-foreground">
            {linkedProject
              ? formatVercelProjectCaption(linkedProject)
              : accountLabel
                ? `Connected as ${accountLabel}`
                : "Choose a Vercel project for this project"}
          </p>
        </div>
        {linkedProject?.webUrl ? (
          <SidebarIconAction
            label="Open project on Vercel"
            icon={<ExternalLink className="size-3.5" aria-hidden="true" />}
            onClick={() => onOpenUrl(linkedProject.webUrl || "")}
          />
        ) : null}
        {linkedProject ? (
          <SidebarIconAction
            label="Unlink Vercel project"
            icon={<Unplug className="size-3.5" aria-hidden="true" />}
            onClick={onUnlinkProject}
          />
        ) : null}
        <SidebarIconAction
          label="Refresh Vercel projects"
          icon={<RefreshCcw className={cn("size-3.5", isLoadingProjects && "animate-spin")} aria-hidden="true" />}
          disabled={isLoadingProjects}
          onClick={onRefreshProjects}
        />
      </div>

      {linkedProject && (linkedProject.framework || linkedProject.link?.productionBranch) ? (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2.5 text-[10px] text-muted-foreground">
          {linkedProject.framework ? (
            <span className="rounded-md bg-muted/70 px-1.5 py-0.5 text-foreground/80">
              {linkedProject.framework}
            </span>
          ) : null}
          {linkedProject.link?.productionBranch ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-foreground/80">
              <GitBranch className="size-2.5 shrink-0 opacity-75" aria-hidden="true" />
              {linkedProject.link.productionBranch}
            </span>
          ) : null}
        </div>
      ) : null}

      {projectsErrorMessage ? (
        <p className="px-4 pb-2 text-xs text-destructive" role="alert">
          {projectsErrorMessage}
        </p>
      ) : null}

      {!linkedProject ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto border-t border-border/50 px-4 py-3">
          {suggestedProject ? (
            <div className="rounded-xl border border-border/70 bg-background/60 p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                <Link2 className="size-3" aria-hidden="true" />
                Suggested match
              </div>
              <p className="mt-1.5 truncate text-[11.5px] font-medium text-foreground">
                {suggestedProject.name}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                {formatVercelProjectCaption(suggestedProject)}
              </p>
              <div className="mt-2.5">
                <Button
                  size="sm"
                  className="h-7 gap-1.5 px-2.5 text-xs"
                  onClick={() => onLinkProject(suggestedProject.id)}
                >
                  <Link2 className="size-3.5" aria-hidden="true" />
                  Link suggested project
                </Button>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-border/70 bg-background/60 p-3">
            <div className="text-xs font-medium text-foreground/90">Match project</div>
            <div className="mt-2.5 space-y-2.5">
              <Select
                className="h-8 text-xs"
                aria-label="Vercel project"
                value={selectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                disabled={isLoadingProjects || projects.length === 0}
              >
                <option value="">Select a Vercel project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} · {project.accountName || project.accountSlug || "Personal"}
                  </option>
                ))}
              </Select>
              {selectedProject ? (
                <div className="rounded-lg bg-muted/50 px-2.5 py-2">
                  <p className="truncate text-[11.5px] font-medium text-foreground">
                    {selectedProject.name}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                    {formatVercelProjectCaption(selectedProject)}
                  </p>
                </div>
              ) : null}
              <div className="space-y-2">
                <Button
                  size="sm"
                  className="h-7 gap-1.5 px-2.5 text-xs"
                  disabled={!selectedProjectId}
                  onClick={() => onLinkProject(selectedProjectId)}
                >
                  <Link2 className="size-3.5" aria-hidden="true" />
                  Link project
                </Button>
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  Auto-matching prefers the connected Git repo when available, then falls back to project naming.
                </p>
              </div>
            </div>
          </div>

          {!projects.length && !isLoadingProjects ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              No Vercel projects were found for this account.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border/50">
          <SidebarSectionHeader
            title="Deployments"
            count={recentDeployments.length}
            actions={(
              <SidebarIconAction
                label="Refresh deployments"
                icon={<RefreshCcw className={cn("size-3.5", isLoadingDeployments && "animate-spin")} aria-hidden="true" />}
                disabled={isLoadingDeployments}
                onClick={onRefreshDeployments}
              />
            )}
          />
          {deploymentsErrorMessage ? (
            <p className="px-4 pt-1 text-xs text-destructive" role="alert">
              {deploymentsErrorMessage}
            </p>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {recentDeployments.length ? (
              <div>
                {recentDeployments.map((deployment) => (
                  <VercelDeploymentRow
                    key={deployment.id}
                    deployment={deployment}
                    projectName={linkedProject.name}
                    isCurrentProduction={deployment.id === currentProductionDeploymentId}
                    isRedeploying={redeployingDeploymentId === deployment.id}
                    onRedeploy={onRedeployDeployment}
                    onOpenUrl={onOpenUrl}
                  />
                ))}
              </div>
            ) : (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                {isLoadingDeployments
                  ? "Loading deployments…"
                  : "No recent deployments found for this project."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
