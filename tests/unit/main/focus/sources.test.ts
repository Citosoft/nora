import test from "node:test";
import assert from "node:assert/strict";
import { collectConnectorSignals } from "@main/focus/sources/connectorSignals";
import { collectForgeSignals } from "@main/focus/sources/forgeSignals";
import { collectGitDirtySignals } from "@main/focus/sources/gitDirty";
import { collectObsidianNoteSignals } from "@main/focus/sources/obsidianNotes";
import type { Connector } from "@shared/types/connectors/connectors.types";

const workspaces = [
  { id: "ws-1", name: "nora-oss", kind: "repository" as const, path: "/tmp/nora-oss" },
  { id: "ws-2", name: "Personal", kind: "personal" as const }
];

test("collectGitDirtySignals reports dirty repositories and skips clean ones", async () => {
  const results = await collectGitDirtySignals(workspaces, {
    status: async () => " M a.ts\n M b.ts\n?? c.ts\n"
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].external.category, "git");
  assert.equal(results[0].external.workspaceId, "ws-1");
  assert.match(results[0].external.detail, /3 uncommitted files/);

  const clean = await collectGitDirtySignals(workspaces, { status: async () => "" });
  assert.equal(clean.length, 0);
});

test("collectForgeSignals collects open PRs, issues and failed CI runs with validated URLs", async () => {
  const results = await collectForgeSignals(workspaces, {
    getForgeOverview: async () => ({
      repo: { provider: "github", host: "github.com", owner: "citosoft", name: "nora", fullName: "citosoft/nora", webUrl: "https://github.com/citosoft/nora" },
      pullRequests: [{
        id: "pr-42", number: 42, title: "Add daily triage", state: "open", draft: false, author: "dan",
        sourceRepository: null, sourceBranch: "feat/triage", targetBranch: "main",
        updatedAt: "2026-12-14T10:00:00Z", webUrl: "https://github.com/citosoft/nora/pull/42"
      }],
      issues: [{
        id: "iss-9", number: 9, title: "Fix crash", state: "open", draft: false, author: "sam",
        sourceRepository: null, sourceBranch: null, targetBranch: null,
        updatedAt: "2026-12-14T09:00:00Z", webUrl: "javascript:alert(1)"
      }],
      workflowRuns: [
        { id: "1", name: "CI", status: "completed", conclusion: "failure", branch: "main", event: "push", updatedAt: "2026-12-14T11:00:00Z", webUrl: "https://github.com/citosoft/nora/actions/runs/1" },
        { id: "2", name: "Lint", status: "completed", conclusion: "success", branch: "main", event: "push", updatedAt: "2026-12-14T11:00:00Z", webUrl: "https://github.com/citosoft/nora/actions/runs/2" }
      ],
      gitlabUserMergeRequests: [],
      gitlabUserMergeRequestsErrorMessage: null,
      errorMessage: null,
      reconnectProvider: null
    })
  });
  assert.deepEqual(results.map((r) => r.external.category), ["pr", "issue", "deploy"]);
  assert.equal(results[0].external.url, "https://github.com/citosoft/nora/pull/42");
  assert.equal(results[1].external.url, null);
  assert.equal(results[2].external.workspaceId, "ws-1");
});

test("collectObsidianNoteSignals extracts unchecked tasks from recent notes and matches workspace folders", async () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  const recentMs = Date.parse("2026-12-14T08:00:00Z");
  const oldMs = Date.parse("2026-11-01T08:00:00Z");
  const uri = "obsidian://open?vault=Projects&file=nora-oss%2Fdaily.md";
  const results = await collectObsidianNoteSignals(workspaces, {
    now: () => now,
    obsidian: {
      isEnabled: () => true,
      resolveWorkspaceTarget: (id) => id === "ws-1" ? { vaultId: "v1", vaultName: "Projects", vaultPath: "/tmp/vault", folder: "nora-oss", pinnedNotes: [] } : null,
      listNotes: async () => ({
        vaultId: "v1",
        vaultName: "Projects",
        folder: null,
        notes: [
          { path: "nora-oss/daily.md", title: "daily", folder: "nora-oss", modifiedAt: recentMs, sizeBytes: 100, obsidianUri: uri },
          { path: "old.md", title: "old", folder: "", modifiedAt: oldMs, sizeBytes: 100, obsidianUri: "obsidian://open?vault=Projects&file=old.md" }
        ]
      }),
      readNote: async () => ({
        path: "nora-oss/daily.md",
        title: "daily",
        folder: "nora-oss",
        modifiedAt: recentMs,
        sizeBytes: 100,
        obsidianUri: uri,
        content: "- [x] Already done\n- [ ] Ship daily triage\n* [ ] Follow up with design\n",
        frontmatterRaw: null,
        frontmatter: {},
        wikilinks: [],
        tags: []
      })
    }
  });
  assert.equal(results.length, 2);
  assert.equal(results[0].external.category, "note");
  assert.equal(results[0].external.title, "Ship daily triage");
  assert.equal(results[0].external.workspaceId, "ws-1");
  assert.equal(results[0].external.url, uri);
});

test("collectConnectorSignals only invokes zero-arg read-only tools with home-triage caller", async () => {
  const called: Array<{ tool: string; caller: string }> = [];
  const linear: Connector = {
    id: "lin", name: "Linear", serverName: "linear", url: "https://mcp.linear.app/mcp", enabled: true,
    auth: { kind: "oauth", signedIn: true, customClient: false },
    access: { workspaces: { kind: "all" }, bots: { kind: "all" } }, status: "connected",
    tools: [
      { name: "create_issue" },
      { name: "list_my_issues", inputSchema: { properties: {} } }
    ]
  };
  const results = await collectConnectorSignals(workspaces, {
    connectors: {
      available: () => [linear],
      async call(_id, tool, _args, context) {
        called.push({ tool, caller: context.caller.kind });
        return {
          content: [],
          structuredContent: {
            issues: [{ id: "ENG-1", title: "Fix auth redirect", state: "In Progress", url: "https://linear.app/team/issue/ENG-1", updatedAt: "2026-12-14T10:00:00Z" }]
          }
        };
      }
    }
  });
  assert.deepEqual(called, [{ tool: "list_my_issues", caller: "home-triage" }]);
  assert.equal(results.length, 1);
  assert.equal(results[0].external.category, "issue");
  assert.equal(results[0].external.title, "Fix auth redirect");
  assert.equal(results[0].external.url, "https://linear.app/team/issue/ENG-1");
});
