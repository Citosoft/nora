import type { VercelDeploymentSummary, VercelProjectSummary } from "@shared/appTypes";

const READY_STATES = new Set(["ready", "succeeded", "success"]);
const ACTIVE_STATES = new Set(["building", "queued", "pending", "initializing"]);
const ERROR_STATES = new Set(["error", "failed", "canceled", "cancelled"]);

export function formatVercelDeploymentState(deployment: VercelDeploymentSummary): string {
  return (deployment.readyState || deployment.state || "unknown").toLowerCase();
}

export function resolveVercelDeploymentBadgeVariant(
  deployment: VercelDeploymentSummary
): "success" | "warning" | "destructive" | "outline" {
  const state = formatVercelDeploymentState(deployment);
  if (READY_STATES.has(state)) {
    return "success";
  }
  if (ACTIVE_STATES.has(state)) {
    return "warning";
  }
  if (ERROR_STATES.has(state)) {
    return "destructive";
  }
  return "outline";
}

export function isVercelDeploymentActive(deployment: VercelDeploymentSummary): boolean {
  return ACTIVE_STATES.has(formatVercelDeploymentState(deployment));
}

export function findCurrentProductionDeploymentId(
  deployments: VercelDeploymentSummary[]
): string | null {
  const productionDeployment = deployments.find((deployment) => {
    const state = formatVercelDeploymentState(deployment);
    const target = (deployment.target || "").toLowerCase();
    return target === "production" && READY_STATES.has(state);
  });
  return productionDeployment?.id ?? null;
}

export function formatVercelProjectCaption(project: VercelProjectSummary): string {
  const parts = [project.accountName || project.accountSlug || "Personal"];
  if (project.link?.repo && project.link?.org) {
    parts.push(`${project.link.org}/${project.link.repo}`);
  }
  return parts.join(" · ");
}

export function formatVercelDeploymentShortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function formatVercelDeploymentFullDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

export function getVercelDeploymentOpenUrl(deployment: VercelDeploymentSummary): string | null {
  return deployment.url || deployment.inspectorUrl || null;
}
