import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  findCurrentProductionDeploymentId,
  formatVercelDeploymentState,
  formatVercelProjectCaption,
  getVercelDeploymentOpenUrl,
  isVercelDeploymentActive,
  resolveVercelDeploymentBadgeVariant
} from "@/components/app/logic/vercelDeploymentUi";
import type { VercelDeploymentSummary, VercelProjectSummary } from "@shared/appTypes";

function createDeployment(overrides: Partial<VercelDeploymentSummary> = {}): VercelDeploymentSummary {
  return {
    id: "dpl_1",
    projectId: "prj_1",
    projectName: "nora-web",
    teamId: null,
    url: "https://nora-web.vercel.app",
    inspectorUrl: "https://vercel.com/team/nora-web/dpl_1",
    createdAt: "2026-11-30T10:00:00.000Z",
    state: "READY",
    readyState: "READY",
    target: "production",
    branch: "main",
    commitSha: "abcdef1234567",
    creator: "daniel",
    ...overrides
  };
}

test("resolveVercelDeploymentBadgeVariant maps deployment states to semantic badge variants", () => {
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: "READY" })), "success");
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: "BUILDING" })), "warning");
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: "QUEUED" })), "warning");
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: "ERROR" })), "destructive");
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: "CANCELED" })), "destructive");
  assert.equal(resolveVercelDeploymentBadgeVariant(createDeployment({ readyState: null, state: "CUSTOM" })), "outline");
});

test("isVercelDeploymentActive identifies in-progress deployment states", () => {
  assert.equal(isVercelDeploymentActive(createDeployment({ readyState: "BUILDING" })), true);
  assert.equal(isVercelDeploymentActive(createDeployment({ readyState: "INITIALIZING" })), true);
  assert.equal(isVercelDeploymentActive(createDeployment({ readyState: "READY" })), false);
  assert.equal(isVercelDeploymentActive(createDeployment({ readyState: "ERROR" })), false);
});

test("findCurrentProductionDeploymentId picks the first ready production deployment", () => {
  const deployments = [
    createDeployment({ id: "dpl_building", target: "production", readyState: "BUILDING" }),
    createDeployment({ id: "dpl_preview", target: "preview", readyState: "READY" }),
    createDeployment({ id: "dpl_prod_ready", target: "production", readyState: "READY" }),
    createDeployment({ id: "dpl_prod_older", target: "production", readyState: "READY" })
  ];

  assert.equal(findCurrentProductionDeploymentId(deployments), "dpl_prod_ready");
  assert.equal(findCurrentProductionDeploymentId([deployments[0], deployments[1]]), null);
});

test("formatVercelProjectCaption and open URL helpers format project metadata cleanly", () => {
  const project: VercelProjectSummary = {
    id: "prj_1",
    name: "nora-web",
    accountId: "acc_1",
    teamId: "team_1",
    accountSlug: "citosoft",
    accountName: "Citosoft",
    framework: "nextjs",
    rootDirectory: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-11-30T10:00:00.000Z",
    webUrl: "https://vercel.com/citosoft/nora-web",
    link: {
      type: "github",
      org: "Citosoft",
      repo: "nora-web",
      repoUrl: "https://github.com/Citosoft/nora-web",
      productionBranch: "main"
    }
  };

  assert.equal(formatVercelProjectCaption(project), "Citosoft · Citosoft/nora-web");
  assert.equal(formatVercelDeploymentState(createDeployment({ readyState: "READY" })), "ready");
  assert.equal(getVercelDeploymentOpenUrl(createDeployment()), "https://nora-web.vercel.app");
  assert.equal(
    getVercelDeploymentOpenUrl(createDeployment({ url: null })),
    "https://vercel.com/team/nora-web/dpl_1"
  );
});

test("VercelPanel uses shared Badge variants and sidebar primitives instead of legacy hardcoded badge overrides", () => {
  const source = readFileSync(join(process.cwd(), "renderer/components/app/panels/VercelPanel.tsx"), "utf8");

  assert.match(source, /SidebarSectionHeader/);
  assert.match(source, /SidebarIconAction/);
  assert.match(source, /resolveVercelDeploymentBadgeVariant/);
  assert.doesNotMatch(source, /!border-emerald-200/);
  assert.doesNotMatch(source, /!bg-sky-600\/15/);
});
