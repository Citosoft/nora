import type {
  ForgeWorkflowJobLog,
  ForgeWorkflowRunStepDetail,
  ForgeAddCommentPayload,
  ForgeBranchPullRequestStatus,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeOverview,
  ForgeRepoSummary,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemComment,
  ForgeWorkItemDetail,
  ForgeWorkItemFileChange,
  ForgeWorkItemKind,
  ForgeWorkItemSummary,
  ForgeWorkflowRunDetail,
  ForgeWorkflowRunSummary
} from "@shared/appTypes";
import { limitForgeDiffForTransport } from "@shared/forgeDiff";
import { randomUUID } from "node:crypto";
import type { ForgeAttentionItem } from "../../types/forgeTriage.types";
import type { CountDiffLinesFn, ForgeProviderRemoteAdapter } from "../../types/forgeRemote.types";
import { getBoolean, getJsonArray, getJsonObject, getJsonObjectArray, getNumber, getString, type JsonObject } from "../../jsonValue";
import { normalizeInlineCommentTarget, validateCommentBody, validateIssueInput, validatePullRequestInput } from "./common";
import { fetchGithubAttention } from "./githubAttention";
import { readForgeResponseError } from "./responseError";
import { assertWorkflowJobId, isWorkflowStatusInFlight } from "./workflow-logs/jobLogRequest";
import { parseGithubJobLog } from "./workflow-logs/githubJobLog";

function buildGithubHeaders(options: ForgeRequestOptions, includeContentType = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json"
  };
  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }
  if (options.githubToken) {
    headers.Authorization = `Bearer ${options.githubToken}`;
  }
  return headers;
}

function buildGithubRepoBaseUrl(repo: ForgeRepoSummary): string {
  return `https://api.github.com/repos/${repo.fullName}`;
}

/**
 * The logs endpoint answers with a redirect to short-lived, pre-signed blob storage. The redirect is followed
 * by hand without headers so the GitHub token is never sent to the storage host.
 */
async function fetchGithubJobLogText(url: string, headers: Record<string, string>): Promise<Response> {
  const response = await fetch(url, { headers, redirect: "manual" });
  const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
  return location ? fetch(location) : response;
}

function mapGithubWorkflowStep(step: JsonObject): ForgeWorkflowRunStepDetail {
  return {
    id: String(getNumber(step.number) ?? randomUUID()),
    name: getString(step.name) ?? "Unnamed step",
    number: getNumber(step.number) ?? 0,
    status: getString(step.status) ?? "unknown",
    conclusion: getString(step.conclusion),
    startedAt: getString(step.started_at),
    completedAt: getString(step.completed_at)
  };
}

export function createGithubForgeRemoteAdapter(countDiffLines: CountDiffLinesFn): ForgeProviderRemoteAdapter {
  function mapPullRequest(item: JsonObject): ForgeWorkItemSummary {
    const user = getJsonObject(item.user);
    const head = getJsonObject(item.head);
    const base = getJsonObject(item.base);
    return {
      id: `github-pr-${getNumber(item.number) ?? 0}`,
      number: getNumber(item.number) ?? 0,
      title: getString(item.title) ?? "",
      state: getString(item.state) ?? "",
      draft: getBoolean(item.draft) === true,
      author: getString(user?.login),
      sourceRepository: null,
      sourceBranch: getString(head?.ref),
      targetBranch: getString(base?.ref),
      updatedAt: getString(item.updated_at) ?? "",
      webUrl: getString(item.html_url) ?? ""
    };
  }

  function mapIssue(item: JsonObject): ForgeWorkItemSummary {
    const user = getJsonObject(item.user);
    return {
      id: `github-issue-${getNumber(item.number) ?? 0}`,
      number: getNumber(item.number) ?? 0,
      title: getString(item.title) ?? "",
      state: getString(item.state) ?? "",
      author: getString(user?.login),
      sourceRepository: null,
      sourceBranch: null,
      targetBranch: null,
      updatedAt: getString(item.updated_at) ?? "",
      webUrl: getString(item.html_url) ?? ""
    };
  }

  function mapIssueComment(item: JsonObject): ForgeWorkItemComment {
    const user = getJsonObject(item.user);
    return {
      id: `github-comment-${getNumber(item.id) ?? 0}`,
      author: getString(user?.login),
      authorAvatarUrl: getString(user?.avatar_url),
      body: getString(item.body) ?? "",
      createdAt: getString(item.created_at) ?? getString(item.updated_at) ?? new Date().toISOString(),
      path: null,
      oldLine: null,
      newLine: null
    };
  }

  function mapReviewComment(item: JsonObject): ForgeWorkItemComment {
    const user = getJsonObject(item.user);
    const side = getString(item.side);
    const line = getNumber(item.line) ?? getNumber(item.original_line);
    const oldLine = side === "LEFT" ? line : null;
    const newLine = side === "RIGHT" || side === null ? line : null;
    return {
      id: `github-review-comment-${getNumber(item.id) ?? 0}`,
      author: getString(user?.login),
      authorAvatarUrl: getString(user?.avatar_url),
      body: getString(item.body) ?? "",
      createdAt: getString(item.created_at) ?? getString(item.updated_at) ?? new Date().toISOString(),
      threadId: String(getNumber(item.pull_request_review_id) ?? getNumber(item.id) ?? randomUUID()),
      path: getString(item.path),
      oldLine,
      newLine
    };
  }

  function mapPullRequestFileChange(item: JsonObject): ForgeWorkItemFileChange {
    const patch = getString(item.patch) ?? "";
    return {
      id: `github-pr-file-${getString(item.sha) ?? getString(item.filename) ?? randomUUID()}`,
      path: getString(item.filename) ?? "",
      previousPath: getString(item.previous_filename),
      additions: getNumber(item.additions) ?? countDiffLines(patch, "+"),
      deletions: getNumber(item.deletions) ?? countDiffLines(patch, "-"),
      diff: limitForgeDiffForTransport(patch)
    };
  }

  function mapWorkflowRun(item: JsonObject): ForgeWorkflowRunSummary {
    return {
      id: `github-workflow-run-${getNumber(item.id) ?? 0}`,
      name: getString(item.display_title) ?? getString(item.name) ?? "Unnamed workflow",
      status: getString(item.status) ?? "unknown",
      conclusion: getString(item.conclusion),
      branch: getString(item.head_branch),
      event: getString(item.event),
      updatedAt: getString(item.updated_at) ?? getString(item.created_at) ?? new Date().toISOString(),
      webUrl: getString(item.html_url) ?? ""
    };
  }

  async function fetchPullRequestHeadSha(
    repo: ForgeRepoSummary,
    number: number,
    headers: Record<string, string>
  ): Promise<string> {
    const response = await fetch(`${buildGithubRepoBaseUrl(repo)}/pulls/${number}`, { headers });
    if (!response.ok) {
      throw await readForgeResponseError("github", response);
    }

    const item = getJsonObject(await response.json()) ?? {};
    const head = getJsonObject(item.head);
    const headSha = getString(head?.sha);
    if (!headSha) {
      throw new Error("GitHub pull request head commit is unavailable for inline comments.");
    }
    return headSha;
  }

  async function fetchOverviewForRepo(repo: ForgeRepoSummary, options: ForgeRequestOptions): Promise<ForgeOverview> {
    const headers = buildGithubHeaders(options);
    const [pullsResponse, issuesResponse, workflowRunsResponse] = await Promise.all([
      fetch(`${buildGithubRepoBaseUrl(repo)}/pulls?state=open&per_page=20`, { headers }),
      fetch(`${buildGithubRepoBaseUrl(repo)}/issues?state=open&per_page=20&sort=updated&direction=desc`, { headers }),
      fetch(`${buildGithubRepoBaseUrl(repo)}/actions/runs?per_page=10`, { headers })
    ]);

    if (!pullsResponse.ok || !issuesResponse.ok || !workflowRunsResponse.ok) {
      throw await readForgeResponseError("github", pullsResponse, issuesResponse, workflowRunsResponse);
    }

    const [pullsPayload, issuesPayload, workflowRunsPayload] = await Promise.all([
      pullsResponse.json(),
      issuesResponse.json(),
      workflowRunsResponse.json()
    ]);
    const pulls = getJsonObjectArray(pullsPayload);
    const issues = getJsonObjectArray(issuesPayload);
    const workflowRuns = getJsonObjectArray(getJsonObject(workflowRunsPayload)?.workflow_runs);

    return {
      repo,
      pullRequests: pulls.map(mapPullRequest),
      issues: issues.filter((item) => !getJsonObject(item.pull_request)).map(mapIssue),
      workflowRuns: workflowRuns.map(mapWorkflowRun),
      gitlabUserMergeRequests: [],
      gitlabUserMergeRequestsErrorMessage: null,
      errorMessage: null,
      reconnectProvider: null
    };
  }

  async function fetchAttentionForRepo(repo: ForgeRepoSummary, options: ForgeRequestOptions): Promise<ForgeAttentionItem[]> {
    return options.githubToken?.trim() ? fetchGithubAttention(repo, buildGithubHeaders(options, true)) : [];
  }

  async function fetchBranchPullRequestStatusForRepo(
    repo: ForgeRepoSummary,
    branch: string,
    options: ForgeRequestOptions
  ): Promise<ForgeBranchPullRequestStatus | null> {
    const normalizedBranch = branch.trim();
    if (!normalizedBranch) {
      return null;
    }

    const headers = buildGithubHeaders(options);
    const branchResponse = await fetch(
      `${buildGithubRepoBaseUrl(repo)}/branches/${encodeURIComponent(normalizedBranch)}`,
      { headers }
    );
    const branchExistsOnRemote = branchResponse.ok;
    if (!branchExistsOnRemote) {
      return {
        branch: normalizedBranch,
        branchExistsOnRemote: false,
        state: "no_pull_request",
        label: "No pull request",
        pullRequestNumber: null,
        webUrl: null
      };
    }

    const response = await fetch(
      `${buildGithubRepoBaseUrl(repo)}/pulls?state=all&head=${encodeURIComponent(`${repo.owner}:${normalizedBranch}`)}&per_page=20&sort=updated&direction=desc`,
      { headers }
    );
    if (!response.ok) {
      return null;
    }

    const payload = await response.json();
    const pulls = getJsonObjectArray(payload);
    const pull = pulls[0] ?? null;
    if (!pull) {
      return {
        branch: normalizedBranch,
        branchExistsOnRemote: true,
        state: "no_pull_request",
        label: "No pull request",
        pullRequestNumber: null,
        webUrl: null
      };
    }

    const state = getString(pull.state) ?? "";
    const isDraft = getBoolean(pull.draft) === true;
    const mergedAt = getString(pull.merged_at);
    const prNumber = getNumber(pull.number);
    const webUrl = getString(pull.html_url) ?? null;
    if (state === "open" && isDraft) {
      return {
        branch: normalizedBranch,
        branchExistsOnRemote: true,
        state: "draft",
        label: "Draft",
        pullRequestNumber: prNumber ?? null,
        webUrl
      };
    }
    if (state === "open") {
      return {
        branch: normalizedBranch,
        branchExistsOnRemote: true,
        state: "open",
        label: "Open",
        pullRequestNumber: prNumber ?? null,
        webUrl
      };
    }
    if (state === "closed" && mergedAt) {
      return {
        branch: normalizedBranch,
        branchExistsOnRemote: true,
        state: "merged",
        label: "Merged",
        pullRequestNumber: prNumber ?? null,
        webUrl
      };
    }
    return {
      branch: normalizedBranch,
      branchExistsOnRemote: true,
      state: "closed",
      label: "Closed",
      pullRequestNumber: prNumber ?? null,
      webUrl
    };
  }

  async function fetchWorkItemDetail(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    const headers = buildGithubHeaders(options);
    const itemPath = kind === "pull_request" ? "pulls" : "issues";
    const fileChangesResponsePromise = kind === "pull_request"
      ? fetch(`${buildGithubRepoBaseUrl(repo)}/pulls/${number}/files?per_page=100`, { headers })
      : Promise.resolve<Response | null>(null);
    const reviewCommentsResponsePromise = kind === "pull_request"
      ? fetch(`${buildGithubRepoBaseUrl(repo)}/pulls/${number}/comments?per_page=100`, { headers })
      : Promise.resolve<Response | null>(null);
    const [itemResponse, commentsResponse, fileChangesResponse, reviewCommentsResponse] = await Promise.all([
      fetch(`${buildGithubRepoBaseUrl(repo)}/${itemPath}/${number}`, { headers }),
      fetch(`${buildGithubRepoBaseUrl(repo)}/issues/${number}/comments?per_page=50`, { headers }),
      fileChangesResponsePromise,
      reviewCommentsResponsePromise
    ]);

    if (
      !itemResponse.ok ||
      !commentsResponse.ok ||
      (fileChangesResponse && !fileChangesResponse.ok) ||
      (reviewCommentsResponse && !reviewCommentsResponse.ok)
    ) {
      throw await readForgeResponseError("github", itemResponse, commentsResponse, fileChangesResponse, reviewCommentsResponse);
    }

    const [itemPayload, commentsPayload, fileChangesPayload, reviewCommentsPayload] = await Promise.all([
      itemResponse.json(),
      commentsResponse.json(),
      fileChangesResponse ? fileChangesResponse.json() : Promise.resolve([]),
      reviewCommentsResponse ? reviewCommentsResponse.json() : Promise.resolve([])
    ]);
    const item = getJsonObject(itemPayload) ?? {};
    const comments = getJsonArray(commentsPayload);
    const reviewComments = getJsonArray(reviewCommentsPayload);
    const fileChanges = getJsonObjectArray(fileChangesPayload)
      .map(mapPullRequestFileChange);
    const labels = getJsonArray(item.labels)
      .map((label) => getString(getJsonObject(label)?.name))
      .filter((label): label is string => !!label);

    return {
      kind,
      item: kind === "pull_request" ? mapPullRequest(item) : mapIssue(item),
      body: getString(item.body) ?? "",
      labels,
      changes: kind === "pull_request" ? fileChanges : [],
      comments: [
        ...comments.map((comment) => mapIssueComment(getJsonObject(comment) ?? {})),
        ...reviewComments.map((comment) => mapReviewComment(getJsonObject(comment) ?? {}))
      ],
      capabilities: {
        supportsInlineComments: kind === "pull_request"
      },
      canMerge: kind === "pull_request" && getString(item.state) === "open" && getBoolean(item.merged) !== true,
      canClose: getString(item.state) === "open",
      canReopen: getString(item.state) === "closed"
    };
  }

  async function fetchWorkflowRunDetailForRepo(
    repo: ForgeRepoSummary,
    runId: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowRunDetail> {
    const headers = buildGithubHeaders(options);
    const [runResponse, jobsResponse] = await Promise.all([
      fetch(`${buildGithubRepoBaseUrl(repo)}/actions/runs/${runId}`, { headers }),
      fetch(`${buildGithubRepoBaseUrl(repo)}/actions/runs/${runId}/jobs?per_page=100`, { headers })
    ]);

    if (!runResponse.ok || !jobsResponse.ok) {
      throw await readForgeResponseError("github", runResponse, jobsResponse);
    }

    const runPayload = getJsonObject(await runResponse.json()) ?? {};
    const jobsPayload = getJsonObject(await jobsResponse.json()) ?? {};
    const jobs = getJsonObjectArray(jobsPayload.jobs)
      .map((job) => ({
        id: String(getNumber(job.id) ?? randomUUID()),
        name: getString(job.name) ?? "Unnamed job",
        status: getString(job.status) ?? "unknown",
        conclusion: getString(job.conclusion),
        startedAt: getString(job.started_at),
        completedAt: getString(job.completed_at),
        webUrl: getString(job.html_url),
        steps: getJsonObjectArray(job.steps).map(mapGithubWorkflowStep)
      }));

    return {
      id: getNumber(runPayload.id) ?? runId,
      name: getString(runPayload.display_title) ?? getString(runPayload.name) ?? `Action #${runId}`,
      status: getString(runPayload.status) ?? "unknown",
      conclusion: getString(runPayload.conclusion),
      branch: getString(runPayload.head_branch),
      event: getString(runPayload.event),
      createdAt: getString(runPayload.created_at) ?? new Date().toISOString(),
      updatedAt: getString(runPayload.updated_at) ?? getString(runPayload.created_at) ?? new Date().toISOString(),
      webUrl: getString(runPayload.html_url) ?? "",
      jobs
    };
  }

  async function fetchWorkflowJobLogForRepo(
    repo: ForgeRepoSummary,
    jobId: string,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowJobLog> {
    assertWorkflowJobId(jobId);
    const headers = buildGithubHeaders(options);
    const baseUrl = buildGithubRepoBaseUrl(repo);
    const [jobResponse, logResponse] = await Promise.all([
      fetch(`${baseUrl}/actions/jobs/${jobId}`, { headers }),
      fetchGithubJobLogText(`${baseUrl}/actions/jobs/${jobId}/logs`, headers)
    ]);
    if (!jobResponse.ok) {
      throw await readForgeResponseError("github", jobResponse);
    }
    const job = getJsonObject(await jobResponse.json()) ?? {};
    if (logResponse.status === 404 || logResponse.status === 410) {
      return {
        state: "unavailable",
        jobId,
        message: isWorkflowStatusInFlight(getString(job.status) ?? "")
          ? "GitHub publishes this job's log once the job finishes."
          : "GitHub no longer has a log for this job. Logs expire after the repository's retention period."
      };
    }
    if (!logResponse.ok) {
      throw await readForgeResponseError("github", logResponse);
    }
    const steps = getJsonObjectArray(job.steps).map(mapGithubWorkflowStep);
    return { state: "ready", jobId, sections: parseGithubJobLog(jobId, await logResponse.text(), steps) };
  }

  async function performWorkItemActionForRepo(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ): Promise<void> {
    const headers = buildGithubHeaders(options, true);
    let response: Response;
    if (action === "merge") {
      if (kind !== "pull_request") {
        throw new Error("Only pull requests can be merged.");
      }
      response = await fetch(`${buildGithubRepoBaseUrl(repo)}/pulls/${number}/merge`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ merge_method: "merge" })
      });
    } else {
      response = await fetch(`${buildGithubRepoBaseUrl(repo)}/issues/${number}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ state: action === "close" ? "closed" : "open" })
      });
    }

    if (!response.ok) {
      throw await readForgeResponseError("github", response);
    }
  }

  async function addWorkItemCommentForRepo(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ): Promise<void> {
    const trimmedBody = validateCommentBody(payload.body);
    const headers = buildGithubHeaders(options, true);

    const inlineTarget = payload.inlineTarget ?? null;
    if (kind === "pull_request" && inlineTarget) {
      const target = normalizeInlineCommentTarget(inlineTarget);
      const commitId = await fetchPullRequestHeadSha(repo, number, headers);
      const response = await fetch(`${buildGithubRepoBaseUrl(repo)}/pulls/${number}/comments`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          body: trimmedBody,
          commit_id: commitId,
          path: target.path,
          side: target.hasNewLine ? "RIGHT" : "LEFT",
          line: target.hasNewLine ? target.newLine : target.oldLine
        })
      });

      if (!response.ok) {
        throw await readForgeResponseError("github", response);
      }
      return;
    }

    const response = await fetch(`${buildGithubRepoBaseUrl(repo)}/issues/${number}/comments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: trimmedBody })
    });

    if (!response.ok) {
      throw await readForgeResponseError("github", response);
    }
  }

  async function createPullRequestForRepo(
    repo: ForgeRepoSummary,
    sourceBranch: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    validatePullRequestInput(sourceBranch, payload);
    const headers = buildGithubHeaders(options, true);
    const response = await fetch(`${buildGithubRepoBaseUrl(repo)}/pulls`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: payload.title.trim(),
        body: payload.body.trim(),
        head: sourceBranch,
        base: payload.baseBranch.trim(),
        draft: payload.draft === true
      })
    });

    if (!response.ok) {
      throw await readForgeResponseError("github", response);
    }

    const item = getJsonObject(await response.json()) ?? {};
    const number = getNumber(item.number);
    if (!number) {
      throw new Error("GitHub pull request number is unavailable.");
    }
    return fetchWorkItemDetail(repo, "pull_request", number, options);
  }

  async function createIssueForRepo(
    repo: ForgeRepoSummary,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    const validated = validateIssueInput(payload);
    const headers = buildGithubHeaders(options, true);
    const response = await fetch(`${buildGithubRepoBaseUrl(repo)}/issues`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: validated.title,
        body: validated.body,
        ...(validated.labels.length ? { labels: validated.labels } : {})
      })
    });

    if (!response.ok) {
      throw await readForgeResponseError("github", response);
    }

    const item = getJsonObject(await response.json()) ?? {};
    const number = getNumber(item.number);
    if (!number) {
      throw new Error("GitHub issue number is unavailable.");
    }
    return fetchWorkItemDetail(repo, "issue", number, options);
  }

  return {
    fetchOverviewForRepo,
    fetchAttentionForRepo,
    fetchUserMergeRequests: async () => [],
    fetchBranchPullRequestStatusForRepo,
    fetchWorkItemDetail,
    fetchWorkflowRunDetailForRepo,
    fetchWorkflowJobLogForRepo,
    performWorkItemActionForRepo,
    addWorkItemCommentForRepo,
    createPullRequestForRepo,
    createIssueForRepo
  };
}
