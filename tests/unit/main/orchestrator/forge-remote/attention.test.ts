import { createForgeHelpers } from "@main/orchestrator/forge";
import { createForgeRemoteOps } from "@main/orchestrator/forgeRemote";
import type { ForgeHelperDeps } from "@main/types/orchestratorForge.types";
import type { ForgeRepoSummary, ProjectSummary } from "@shared/appTypes";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

const github: ForgeRepoSummary = { provider: "github", host: "github.com", owner: "owner", name: "repo", fullName: "owner/repo", webUrl: "https://github.com/owner/repo" };
const gitlab: ForgeRepoSummary = { ...github, provider: "gitlab", host: "gitlab.example" };

function mockFetch(t: TestContext, respond: (url: string, init?: RequestInit) => unknown): void {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (input, init) => new Response(JSON.stringify(respond(String(input), init)), { status: 200 });
}

test("GitHub attention keeps review requests, assigned issues and the user's blocked pull requests", async (t) => {
  const own = (number: number, state: string, reviews: object[] = [], requested: object[] = []) => ({
    number, commits: { nodes: [{ commit: { statusCheckRollup: { state } } }] },
    latestOpinionatedReviews: { nodes: reviews }, reviewRequests: { nodes: requested }
  });
  const rejected = { state: "CHANGES_REQUESTED", author: { login: "sam" } };
  mockFetch(t, () => ({ data: {
    reviews: { nodes: [{ number: 1 }] },
    issues: { nodes: [{ number: 2 }] },
    own: { nodes: [own(3, "FAILURE", [rejected]), own(4, "SUCCESS"), own(5, "SUCCESS", [rejected], [{ requestedReviewer: { login: "sam" } }])] }
  } }));
  const items = await createForgeRemoteOps(() => 0).fetchForgeAttentionForRepo(github, { githubToken: "token" });
  assert.deepEqual(items.map(({ item, reasons }) => [item.number, reasons]), [
    [1, ["review-requested"]], [3, ["changes-requested", "ci-failed"]], [2, ["assigned"]]
  ]);
});

test("GitLab attention drops reviews the user has already given", async (t) => {
  const mr = (iid: string, reviewState: string, status = "SUCCESS") => ({
    iid, headPipeline: { status }, reviewers: { nodes: [{ username: "me", mergeRequestInteraction: { reviewState } }] }
  });
  mockFetch(t, (url) => url.endsWith("/api/graphql") ? { data: { currentUser: {
    username: "me",
    reviewRequestedMergeRequests: { nodes: [mr("1", "UNREVIEWED"), mr("2", "APPROVED")] },
    authoredMergeRequests: { nodes: [mr("3", "REQUESTED_CHANGES"), mr("4", "UNREVIEWED", "FAILED"), mr("5", "UNREVIEWED")] }
  } } } : [{ iid: 6 }]);
  const items = await createForgeRemoteOps(() => 0).fetchForgeAttentionForRepo(gitlab, { gitlabToken: "token" });
  assert.deepEqual(items.map(({ item, reasons }) => [item.number, reasons]), [
    [1, ["review-requested"]], [3, ["changes-requested"]], [4, ["ci-failed"]], [6, ["assigned"]]
  ]);
});

test("signed-out attention makes no request, and GraphQL errors without data are failures", async (t) => {
  let calls = 0;
  mockFetch(t, () => { calls++; return { data: null, errors: [{ message: "nope" }] }; });
  const ops = createForgeRemoteOps(() => 0);
  assert.deepEqual(await ops.fetchForgeAttentionForRepo(github, {}), []);
  assert.equal(calls, 0);
  await assert.rejects(ops.fetchForgeAttentionForRepo(github, { githubToken: "token" }), /Couldn't load your work from GitHub/);
});

test("triage sends the GitLab token only to the host it belongs to", async (t) => {
  const tokens: Array<string | null> = [];
  mockFetch(t, (url, init) => {
    tokens.push(new Headers(init?.headers).get("PRIVATE-TOKEN"));
    return url.endsWith("/api/graphql") ? { data: { currentUser: null } } : [];
  });
  const project = { id: "p", versionControl: "git" } as ProjectSummary;
  const ops = createForgeRemoteOps(() => 0);
  // Triage only uses the repository lookup and the two reads.
  const deps = {
    ...ops,
    resolveProjectSummaryById: async () => project,
    getProjectTarget: () => ({}),
    getWorkspaceForgeRepo: async () => gitlab
  } as unknown as ForgeHelperDeps;
  const helpers = createForgeHelpers(deps);
  await helpers.getForgeTriage("p", { gitlabToken: "token" });
  assert.ok(tokens.length > 0 && tokens.every((token) => token === null));
  tokens.length = 0;
  await helpers.getForgeTriage("p", { gitlabToken: "token", gitlabHost: "https://GitLab.example/" });
  assert.ok(tokens.length > 0 && tokens.every((token) => token === "token"));
});
