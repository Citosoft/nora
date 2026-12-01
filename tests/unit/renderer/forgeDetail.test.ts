import assert from "node:assert/strict";
import { test } from "node:test";
import type { ForgeWorkItemSummary } from "@shared/appTypes";
import {
  formatForgeDetailTimestamp,
  formatForgeReferenceNumber,
  getAuthorInitials,
  resolveForgeDetailProvider,
  resolveForgeStateBadge,
  summarizeForgeDiffStats
} from "@/components/app/logic/forge-items/detail";

function makeItem(id: string, webUrl: string): ForgeWorkItemSummary {
  return {
    id,
    number: 12,
    title: "Sample",
    state: "open",
    author: "Ada",
    updatedAt: "2026-11-30T20:00:00Z",
    webUrl,
    draft: false,
    sourceBranch: null,
    targetBranch: null,
    sourceRepository: null
  };
}

test("resolveForgeDetailProvider detects GitLab from item id or URL and falls back otherwise", () => {
  assert.equal(
    resolveForgeDetailProvider({ item: makeItem("gitlab-12", "https://gitlab.example.com/org/repo/-/merge_requests/12") }, "github"),
    "gitlab"
  );
  assert.equal(
    resolveForgeDetailProvider({ item: makeItem("mr-12", "https://git.corp.local/org/repo/-/issues/12") }, "github"),
    "gitlab"
  );
  assert.equal(
    resolveForgeDetailProvider({ item: makeItem("gh-12", "https://github.com/org/repo/pull/12") }, "github"),
    "github"
  );
  assert.equal(resolveForgeDetailProvider(null, "gitlab"), "gitlab");
});

test("formatForgeReferenceNumber uses ! for GitLab merge requests and # otherwise", () => {
  assert.equal(formatForgeReferenceNumber("pull_request", "gitlab", 42), "!42");
  assert.equal(formatForgeReferenceNumber("pull_request", "github", 42), "#42");
  assert.equal(formatForgeReferenceNumber("issue", "gitlab", 7), "#7");
  assert.equal(formatForgeReferenceNumber("issue", "github", 7), "#7");
});

test("resolveForgeStateBadge maps draft, open, merged, closed, and unknown states", () => {
  assert.deepEqual(resolveForgeStateBadge("open", true), { label: "Draft", variant: "warning" });
  assert.deepEqual(resolveForgeStateBadge("opened", false), { label: "Open", variant: "success" });
  assert.deepEqual(resolveForgeStateBadge("merged", false), { label: "Merged", variant: "success" });
  assert.deepEqual(resolveForgeStateBadge("closed", false), { label: "Closed", variant: "destructive" });
  assert.deepEqual(resolveForgeStateBadge("declined", false), { label: "Declined", variant: "destructive" });
  assert.deepEqual(resolveForgeStateBadge("locked", false), { label: "locked", variant: "outline" });
});

test("getAuthorInitials, summarizeForgeDiffStats, and formatForgeDetailTimestamp handle edge cases", () => {
  assert.equal(getAuthorInitials("Ada Lovelace"), "AL");
  assert.equal(getAuthorInitials("octocat"), "OC");
  assert.equal(getAuthorInitials(null), "?");

  assert.deepEqual(
    summarizeForgeDiffStats([
      { additions: 10, deletions: 2 },
      { additions: 5, deletions: 8 }
    ]),
    { fileCount: 2, additions: 15, deletions: 10 }
  );
  assert.deepEqual(summarizeForgeDiffStats([]), { fileCount: 0, additions: 0, deletions: 0 });

  assert.equal(formatForgeDetailTimestamp("not-a-date"), "Unknown");
  assert.notEqual(formatForgeDetailTimestamp("2026-11-30T20:00:00Z"), "Unknown");
});
