import assert from "node:assert/strict";
import { test } from "node:test";
import type { ForgeWorkItemSummary } from "@shared/appTypes";
import {
  buildForgeExternalUrls,
  buildIssueHubModel,
  buildIssueHubStats,
  buildPullRequestHubModel,
  buildPullRequestHubStats,
  formatRelativeForgeAge
} from "@/components/app/logic/forge-items/hub";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function makeItem(overrides: Partial<ForgeWorkItemSummary> & { id: string; number: number; title: string }): ForgeWorkItemSummary {
  return {
    state: "open",
    author: "Ada",
    updatedAt: new Date(NOW - DAY).toISOString(),
    webUrl: `https://github.com/org/repo/pull/${overrides.number}`,
    draft: false,
    sourceBranch: null,
    targetBranch: "main",
    sourceRepository: "org/repo",
    ...overrides
  };
}

test("buildPullRequestHubModel partitions local-branch, ready, stale, draft, and cross-project GitLab requests without duplication", () => {
  const localPr = makeItem({ id: "1", number: 1, title: "Local worktree PR", sourceBranch: "feat/hub", author: "Ada", updatedAt: new Date(NOW - 2 * DAY).toISOString() });
  const readyPr = makeItem({ id: "2", number: 2, title: "Ready PR", sourceBranch: "feat/other", targetBranch: "main", author: "Grace", updatedAt: new Date(NOW - 3 * DAY).toISOString() });
  const stalePr = makeItem({ id: "3", number: 3, title: "Stale PR", sourceBranch: "feat/old", targetBranch: "release", author: "Ada", updatedAt: new Date(NOW - 20 * DAY).toISOString() });
  const draftPr = makeItem({ id: "4", number: 4, title: "Draft PR", draft: true, sourceBranch: "wip/x", targetBranch: "main", author: "Linus", updatedAt: new Date(NOW - 1 * DAY).toISOString() });
  const externalMr = makeItem({ id: "5", number: 99, title: "Other repo MR", sourceBranch: "fix/ext", author: "Ada" });

  const model = buildPullRequestHubModel({
    pullRequests: [localPr, readyPr, stalePr, draftPr],
    gitlabUserMergeRequests: [localPr, externalMr],
    worktreeBranches: ["main", "feat/hub"],
    nowMs: NOW
  });

  assert.deepEqual(model.stats, {
    total: 4,
    readyCount: 3,
    draftCount: 1,
    recentCount: 3,
    staleCount: 1,
    localBranchMatchCount: 1
  });
  assert.deepEqual(model.localBranchItems.map((i) => i.id), ["1"]);
  assert.deepEqual(model.readyItems.map((i) => i.id), ["2"]);
  assert.deepEqual(model.staleItems.map((i) => i.id), ["3"]);
  assert.deepEqual(model.draftItems.map((i) => i.id), ["4"]);
  assert.deepEqual(model.assignedElsewhereItems.map((i) => i.id), ["5"]);
  assert.deepEqual(model.byTargetBranch, [
    { key: "main", label: "main", count: 3 },
    { key: "release", label: "release", count: 1 }
  ]);
  assert.deepEqual(model.byAuthor[0], { key: "Ada", label: "Ada", count: 2 });

  const stats = buildPullRequestHubStats(model, 2);
  assert.deepEqual(stats.map((s) => [s.id, s.value, s.tone]), [
    ["ready", 3, undefined],
    ["drafts", 1, undefined],
    ["stale", 1, "attention"],
    ["local-branches", 1, undefined]
  ]);
  assert.equal(stats[3]?.hint, "Across 2 worktrees");
});

test("buildPullRequestHubStats shows recent activity instead of stale work when nothing is stale", () => {
  const model = buildPullRequestHubModel({
    pullRequests: [makeItem({ id: "1", number: 1, title: "Fresh", sourceBranch: "feat/a" })],
    worktreeBranches: [],
    nowMs: NOW
  });
  const third = buildPullRequestHubStats(model, 1)[2];
  assert.deepEqual([third?.id, third?.value, third?.tone], ["recent", 1, undefined]);
});

test("buildIssueHubModel groups issues by recency and counts unique contributors", () => {
  const recent = makeItem({ id: "i1", number: 10, title: "Fresh bug", author: "Ada", updatedAt: new Date(NOW - 2 * DAY).toISOString() });
  const month = makeItem({ id: "i2", number: 11, title: "Mid-month task", author: "Grace", updatedAt: new Date(NOW - 15 * DAY).toISOString() });
  const older = makeItem({ id: "i3", number: 12, title: "Old issue", author: "Ada", updatedAt: new Date(NOW - 45 * DAY).toISOString() });

  const model = buildIssueHubModel({ issues: [recent, month, older], nowMs: NOW });

  assert.deepEqual(model.stats, {
    total: 3,
    activeThisWeekCount: 1,
    quietCount: 1,
    contributorCount: 2
  });
  assert.deepEqual(model.recentItems.map((i) => i.id), ["i1"]);
  assert.deepEqual(model.thisMonthItems.map((i) => i.id), ["i2"]);
  assert.deepEqual(model.olderItems.map((i) => i.id), ["i3"]);
  assert.deepEqual(model.byAuthor, [
    { key: "Ada", label: "Ada", count: 2 },
    { key: "Grace", label: "Grace", count: 1 }
  ]);
  assert.deepEqual(buildIssueHubStats(model).map((s) => [s.id, s.value]), [
    ["open", 3],
    ["active-week", 1],
    ["quiet", 1],
    ["contributors", 2]
  ]);
});

test("formatRelativeForgeAge and buildForgeExternalUrls handle GitHub and GitLab formats", () => {
  assert.equal(formatRelativeForgeAge(new Date(NOW - 20_000).toISOString(), NOW), "Just now");
  assert.equal(formatRelativeForgeAge(new Date(NOW - 3 * 60 * 60 * 1000).toISOString(), NOW), "3h ago");
  assert.equal(formatRelativeForgeAge(new Date(NOW - 5 * DAY).toISOString(), NOW), "5d ago");
  assert.equal(formatRelativeForgeAge(new Date(NOW - 21 * DAY).toISOString(), NOW), "3w ago");
  assert.equal(formatRelativeForgeAge(new Date(NOW - 90 * DAY).toISOString(), NOW), "3mo ago");
  assert.equal(formatRelativeForgeAge("invalid", NOW), "");

  assert.deepEqual(buildForgeExternalUrls({ provider: "github", webUrl: "https://github.com/org/repo/" }, "pull_request"), {
    listUrl: "https://github.com/org/repo/pulls",
    newIssueUrl: "https://github.com/org/repo/issues/new"
  });
  assert.deepEqual(buildForgeExternalUrls({ provider: "gitlab", webUrl: "https://gitlab.com/org/repo" }, "pull_request"), {
    listUrl: "https://gitlab.com/org/repo/-/merge_requests",
    newIssueUrl: "https://gitlab.com/org/repo/-/issues/new"
  });
  assert.deepEqual(buildForgeExternalUrls({ provider: "gitlab", webUrl: "https://gitlab.com/org/repo" }, "issue"), {
    listUrl: "https://gitlab.com/org/repo/-/issues",
    newIssueUrl: "https://gitlab.com/org/repo/-/issues/new"
  });
});
