import { createForgeHelpers } from "@main/orchestrator/forge";
import { verifyGitlabPersonalAccessToken } from "@main/orchestrator/forge-remote/gitlabTokenVerification";
import { createForgeRemoteOps } from "@main/orchestrator/forgeRemote";
import type { ForgeHelperDeps } from "@main/types/orchestratorForge.types";
import type { ForgeRepoSummary, ProjectSummary } from "@shared/appTypes";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

const gitlabRepo: ForgeRepoSummary = {
  provider: "gitlab",
  host: "gitlab.example.com",
  owner: "team",
  name: "app",
  fullName: "team/app",
  webUrl: "https://gitlab.example.com/team/app"
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function createHelpers(repo: ForgeRepoSummary | null = gitlabRepo) {
  const project = { id: "project-1", versionControl: "git" } as ProjectSummary;
  const ops = createForgeRemoteOps(() => 0);
  const deps = {
    ...ops,
    resolveProjectSummaryById: async () => project,
    getProjectTarget: () => ({}),
    getWorkspaceForgeRepo: async () => repo
  } as unknown as ForgeHelperDeps;
  return createForgeHelpers(deps);
}

function withMockFetch(t: TestContext, handler: (url: string, init?: RequestInit) => Promise<Response> | Response): void {
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  console.warn = () => {};
  t.after(() => {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  });
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  };
}

test("verifyGitlabPersonalAccessToken classifies expired, invalid, empty, unreachable, and valid tokens", async (t) => {
  const seenTokens: Array<string | null> = [];
  const seenUrls: string[] = [];

  withMockFetch(t, (url, init) => {
    seenUrls.push(url);
    const token = new Headers(init?.headers).get("PRIVATE-TOKEN");
    seenTokens.push(token);
    if (token === "glpat-expired") {
      return jsonResponse({
        error: "invalid_token",
        error_description: "Token is expired. You can either do re-authorization or token refresh."
      }, 401);
    }
    if (token === "glpat-bad") {
      return jsonResponse({ message: "401 Unauthorized" }, 401);
    }
    if (token === "glpat-low-scope") {
      return jsonResponse({ error: "insufficient_scope" }, 403);
    }
    if (token === "glpat-valid") {
      return jsonResponse({ username: "alice", name: "Alice" }, 200);
    }
    throw new Error("ECONNREFUSED");
  });

  const emptyResult = await verifyGitlabPersonalAccessToken("gitlab.com", "   ");
  assert.equal(emptyResult.status, "invalid");
  assert.equal(seenUrls.length, 0);

  const expiredResult = await verifyGitlabPersonalAccessToken("https://GitLab.Example.com/", "glpat-expired");
  assert.equal(expiredResult.status, "expired");
  assert.equal(expiredResult.host, "gitlab.example.com");
  assert.match(expiredResult.message, /expired/i);

  const invalidResult = await verifyGitlabPersonalAccessToken("gitlab.example.com", "glpat-bad");
  assert.equal(invalidResult.status, "invalid");
  assert.match(invalidResult.message, /rejected/i);

  const scopeResult = await verifyGitlabPersonalAccessToken("gitlab.example.com", "glpat-low-scope");
  assert.equal(scopeResult.status, "invalid");
  assert.match(scopeResult.message, /scope/i);

  const unreachableResult = await verifyGitlabPersonalAccessToken("gitlab.example.com", "glpat-network");
  assert.equal(unreachableResult.status, "unreachable");

  const validResult = await verifyGitlabPersonalAccessToken("https://GitLab.Example.com/", "  glpat-valid\n");
  assert.deepEqual(validResult, {
    status: "valid",
    host: "gitlab.example.com",
    accountLabel: "alice"
  });
  assert.equal(seenUrls.at(-1), "https://gitlab.example.com/api/v4/user");
  assert.equal(seenTokens.at(-1), "glpat-valid");
});

test("expired GitLab token flow: error offers reconnect, invalid/cancelled token stays retryable, valid replacement restores access", async (t) => {
  withMockFetch(t, (url, init) => {
    const token = new Headers(init?.headers).get("PRIVATE-TOKEN");
    if (token === "glpat-expired") {
      return jsonResponse({
        error: "invalid_token",
        error_description: "Token is expired. You can either do re-authorization or token refresh."
      }, 401);
    }
    if (token !== "glpat-fresh") {
      return jsonResponse({ message: "401 Unauthorized" }, 401);
    }
    if (url.endsWith("/api/v4/user")) {
      return jsonResponse({ username: "alice" }, 200);
    }
    if (url.includes("/merge_requests?")) {
      return jsonResponse([{ iid: 14, title: "Restore GitLab reconnect", state: "opened" }], 200);
    }
    return jsonResponse([], 200);
  });

  const helpers = createHelpers(gitlabRepo);

  // 1. Expired token produces a GitLab reconnect error.
  const expiredOverview = await helpers.getForgeOverview("project-1", { gitlabToken: "glpat-expired" });
  assert.equal(expiredOverview.reconnectProvider, "gitlab");
  assert.equal(expiredOverview.errorMessage, "Your GitLab token expired. Reconnect your account and try again.");

  // 2. Opening token setup verifies against the active workspace's GitLab host when gitlabHost is unset.
  const expiredCheck = await helpers.verifyGitlabToken({ gitlabToken: "glpat-expired", projectId: "project-1" });
  assert.equal(expiredCheck.status, "expired");
  assert.equal(expiredCheck.host, "gitlab.example.com");

  // 3. Entering an invalid replacement token reports invalid and leaves reconnect/retry available.
  const invalidCheck = await helpers.verifyGitlabToken({ gitlabToken: "glpat-wrong", projectId: "project-1" });
  assert.equal(invalidCheck.status, "invalid");
  const invalidOverview = await helpers.getForgeOverview("project-1", { gitlabToken: "glpat-wrong" });
  assert.equal(invalidOverview.reconnectProvider, "gitlab");
  assert.ok(invalidOverview.errorMessage);

  // 4. Cancelling (clearing the token on a private repo) still leaves reconnect/retry available.
  const clearedOverview = await helpers.getForgeOverview("project-1", { gitlabToken: "" });
  assert.equal(clearedOverview.reconnectProvider, "gitlab");
  assert.ok(clearedOverview.errorMessage);

  // 5. Pasting a valid replacement token (even with surrounding whitespace) verifies and restores access.
  const validCheck = await helpers.verifyGitlabToken({ gitlabToken: " glpat-fresh ", projectId: "project-1" });
  assert.deepEqual(validCheck, {
    status: "valid",
    host: "gitlab.example.com",
    accountLabel: "alice"
  });
  const restoredOverview = await helpers.getForgeOverview("project-1", { gitlabToken: " glpat-fresh " });
  assert.equal(restoredOverview.errorMessage, null);
  assert.equal(restoredOverview.reconnectProvider, null);
  assert.equal(restoredOverview.repo?.fullName, "team/app");
  assert.deepEqual(restoredOverview.pullRequests.map((mr) => mr.number), [14]);
});
