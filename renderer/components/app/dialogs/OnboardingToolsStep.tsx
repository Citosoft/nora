import { onboardingToolsStatus, partitionOnboardingTools } from "@/components/app/logic/onboardingTools";
import { useOnboardingSignIns } from "@/components/app/hooks/useOnboardingSignIns";
import { ProviderSignInControl } from "@/components/app/panels/conversations/ProviderSignInControl";
import { formatInstallLogText } from "@/components/app/logic/terminalLogText";
import { formatDependencyLabel, getMissingInstallDependencies } from "@/components/app/logic/toolInstallDependencies";
import { SettingsSwitch, ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { FeaturedProviderStatusProps, OnboardingToolsStepProps } from "@/components/app/types/onboardingTools.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AgentCatalogEntry } from "@shared/appTypes";
import { CheckCircle2, ChevronDown, Download, LoaderCircle, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

interface ToolInstallMeta {
  canInstall: boolean;
  needsManualSetup: boolean;
  isInstalling: boolean;
  hasMissingInstallDependencies: boolean;
  missingInstallDependencyLabel: string;
}

function getToolInstallMeta(
  tool: AgentCatalogEntry,
  installCommandDrafts: Record<string, string>,
  dependencyReport: OnboardingToolsStepProps["dependencyReport"]
): ToolInstallMeta {
  const canInstall = !tool.detected && tool.installTemplate.trim().length > 0;
  const needsManualSetup = !tool.detected && tool.installTemplate.trim().length === 0;
  const installCommand = (installCommandDrafts[tool.id]?.trim() || tool.installTemplate).trim();
  const missingInstallDependencies = getMissingInstallDependencies(installCommand, dependencyReport);
  return {
    canInstall,
    needsManualSetup,
    isInstalling: tool.installStatus === "running",
    hasMissingInstallDependencies: missingInstallDependencies.length > 0,
    missingInstallDependencyLabel: missingInstallDependencies.map((dependencyId) => formatDependencyLabel(dependencyId)).join(", ")
  };
}

function FeaturedProviderStatus({ tool, isInstalling, signIn }: FeaturedProviderStatusProps) {
  if (isInstalling) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-foreground">
        <LoaderCircle className="size-3 animate-spin text-primary" aria-hidden="true" />
        Installing
      </span>
    );
  }
  if (signIn?.status === "signed-out") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
        Signed out
      </span>
    );
  }
  if (signIn?.status === "checking") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
        <LoaderCircle className="size-3 motion-safe:animate-spin" aria-hidden="true" />
        Checking
      </span>
    );
  }
  if (signIn?.status === "ready") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Ready
      </span>
    );
  }
  if (tool.detected) {
    return (
      <span className="inline-flex items-center rounded-full border border-border/70 bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
        Installed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border/70 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      Not installed
    </span>
  );
}

export function OnboardingToolsStep({
  tools,
  installCommandDrafts,
  dependencyReport,
  isRefreshingTools,
  onRefreshTools,
  onOpenInstallPopover,
  onSetToolEnabled,
  onGoToDependencies
}: OnboardingToolsStepProps) {
  const partition = useMemo(() => partitionOnboardingTools(tools), [tools]);
  const signIns = useOnboardingSignIns(partition.featured);
  const installedExtras = partition.extras.filter((tool) => tool.detected).length;
  const hasInstallingExtra = partition.extras.some((tool) => tool.installStatus === "running");
  const [showExtras, setShowExtras] = useState(false);

  useEffect(() => {
    if (hasInstallingExtra) {
      setShowExtras(true);
    }
  }, [hasInstallingExtra]);

  const extraPreviewNames = useMemo(() => {
    const names = partition.extras.slice(0, 4).map((tool) => tool.label);
    return partition.extras.length > 4 ? `${names.join(", ")}, and more` : names.join(", ");
  }, [partition.extras]);

  const statusText = onboardingToolsStatus(partition, signIns);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {statusText}
        </p>
        <Button variant="outline" size="sm" onClick={onRefreshTools} disabled={isRefreshingTools}>
          <RefreshCcw className={`size-3.5 ${isRefreshingTools ? "animate-spin" : ""}`} aria-hidden="true" />
          Recheck
        </Button>
      </div>

      <section aria-label="Main providers" className="space-y-2.5">
        <div className="text-xs font-medium text-muted-foreground">Main providers</div>
        <div className="grid gap-3 md:grid-cols-3">
          {partition.featured.map((tool) => {
            const meta = getToolInstallMeta(tool, installCommandDrafts, dependencyReport);
            const signIn = signIns.get(tool.id) ?? null;
            const isReady = signIn?.status === "ready";
            return (
              <div
                key={tool.id}
                className={[
                  "flex min-w-0 flex-col justify-between gap-4 rounded-xl border p-4 transition-colors",
                  isReady
                    ? "border-primary/40 bg-primary/[0.04]"
                    : "border-border/70 bg-card"
                ].join(" ")}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <AgentToolIcon toolId={tool.id} label={tool.label} className="size-10 shrink-0" />
                    <FeaturedProviderStatus tool={tool} isInstalling={meta.isInstalling} signIn={signIn} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-foreground">{tool.label}</div>
                    <p className="mt-1 text-sm leading-snug text-muted-foreground">{tool.description}</p>
                    {meta.canInstall && meta.hasMissingInstallDependencies ? (
                      <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                        Requires {meta.missingInstallDependencyLabel}. Install dependencies first.
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-2">
                  {signIn?.status === "signed-out" ? (
                    <ProviderSignInControl provider={signIn.provider} buttonClassName="w-full" />
                  ) : null}
                  {tool.detected ? (
                    <ToggleButton
                      checked={tool.enabled}
                      onChange={(enabled) => onSetToolEnabled(tool.id, enabled)}
                      label={tool.enabled ? "Enabled" : "Disabled"}
                      accessibleName={`Enable ${tool.label}`}
                      disabled={meta.isInstalling || isRefreshingTools}
                    />
                  ) : meta.canInstall && meta.hasMissingInstallDependencies ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={onGoToDependencies}
                      disabled={isRefreshingTools}
                    >
                      Install dependencies
                    </Button>
                  ) : meta.canInstall ? (
                    <Button
                      type="button"
                      className="w-full"
                      onClick={(event) => onOpenInstallPopover(tool.id, event)}
                      disabled={meta.isInstalling || isRefreshingTools}
                    >
                      {meta.isInstalling ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="size-4" aria-hidden="true" />
                      )}
                      {meta.isInstalling ? "Installing…" : "Install"}
                    </Button>
                  ) : meta.needsManualSetup ? (
                    <Button type="button" variant="outline" className="w-full" disabled>
                      Setup unavailable
                    </Button>
                  ) : null}

                  {tool.installLog.length > 0 ? (
                    <pre className="terminal-text max-h-24 overflow-auto rounded-md border border-border/60 bg-background p-2 text-xs leading-5 text-muted-foreground">
                      {formatInstallLogText(tool.installLog)}
                    </pre>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {partition.extras.length > 0 ? (
        <section aria-label="More providers" className="overflow-hidden rounded-xl border border-border/70 bg-card/60">
          <button
            type="button"
            onClick={() => setShowExtras((current) => !current)}
            aria-expanded={showExtras}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">More providers</div>
              {extraPreviewNames ? (
                <div className="mt-0.5 truncate text-xs text-muted-foreground">{extraPreviewNames}</div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {installedExtras > 0 ? (
                <Badge variant="outline" className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {installedExtras} installed
                </Badge>
              ) : null}
              <Badge variant="outline" className="text-muted-foreground">
                {partition.extras.length} more
              </Badge>
              <ChevronDown
                className={`size-4 text-muted-foreground transition-transform ${showExtras ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </div>
          </button>

          {showExtras ? (
            <div className="grid gap-2 border-t border-border/60 bg-background/40 p-3 sm:grid-cols-2">
              {partition.extras.map((tool) => {
                const meta = getToolInstallMeta(tool, installCommandDrafts, dependencyReport);
                const statusSubtitle = meta.isInstalling
                  ? "Installing…"
                  : tool.detected
                    ? tool.enabled
                      ? "Installed"
                      : "Installed · Disabled"
                    : meta.canInstall && meta.hasMissingInstallDependencies
                      ? `Requires ${meta.missingInstallDependencyLabel}`
                      : tool.description;
                return (
                  <div
                    key={tool.id}
                    className={[
                      "min-w-0 rounded-lg border px-3 py-2.5 transition-colors",
                      tool.detected && tool.enabled
                        ? "border-primary/35 bg-primary/[0.03]"
                        : "border-border/60 bg-card"
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AgentToolIcon toolId={tool.id} label={tool.label} className="size-8 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground">{tool.label}</div>
                          <div
                            className={[
                              "truncate text-xs",
                              tool.detected && tool.enabled
                                ? "text-emerald-700 dark:text-emerald-300"
                                : meta.canInstall && meta.hasMissingInstallDependencies
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-muted-foreground"
                            ].join(" ")}
                          >
                            {statusSubtitle}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {tool.detected ? (
                          <SettingsSwitch
                            checked={tool.enabled}
                            onChange={(enabled) => onSetToolEnabled(tool.id, enabled)}
                            accessibleName={`Enable ${tool.label}`}
                            disabled={meta.isInstalling || isRefreshingTools}
                          />
                        ) : meta.canInstall && meta.hasMissingInstallDependencies ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onGoToDependencies}
                            disabled={isRefreshingTools}
                          >
                            Dependencies
                          </Button>
                        ) : meta.canInstall ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={(event) => onOpenInstallPopover(tool.id, event)}
                            disabled={meta.isInstalling || isRefreshingTools}
                          >
                            {meta.isInstalling ? (
                              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              "Install"
                            )}
                          </Button>
                        ) : meta.needsManualSetup ? (
                          <Button type="button" size="sm" variant="outline" disabled>
                            Unavailable
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {tool.installLog.length > 0 ? (
                      <pre className="terminal-text mt-2 max-h-24 overflow-auto rounded-md border border-border/60 bg-background p-2 text-xs leading-5 text-muted-foreground">
                        {formatInstallLogText(tool.installLog)}
                      </pre>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
