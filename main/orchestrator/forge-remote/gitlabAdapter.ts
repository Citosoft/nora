import type {
  ForgeWorkflowJobLog,
  ForgeAddCommentPayload,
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
import { normalizeGitlabHost } from "@shared/forgeHost";
import { randomUUID } from "node:crypto";
import type { CountDiffLinesFn, ForgeProviderRemoteAdapter } from "../../types/forgeRemote.types";
import type { ForgeAttentionItem } from "../../types/forgeTriage.types";
import { getBoolean, getJsonArray, getJsonObject, getJsonObjectArray, getNumber, getString, type JsonObject } from "../../jsonValue";
import { normalizeGitlabCommentBody } from "../forgeCommentFormatting";
import { normalizeInlineCommentTarget, validateCommentBody, validateIssueInput, validatePullRequestInput } from "./common";
import { fetchGitlabMergeRequestAttention } from "./gitlabAttention";
import { readForgeResponseError } from "./responseError";
import { assertWorkflowJobId } from "./workflow-logs/jobLogRequest";
import { parseGitlabJobLog } from "./workflow-logs/gitlabJobLog";

function buildGitlabHeaders(options: ForgeRequestOptions, includeContentType = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }
  const token = options.gitlabToken?.trim();
  if (token) {
    headers["PRIVATE-TOKEN"] = token;
  }
  return headers;
}

function buildGitlabProjectBaseUrl(repo: ForgeRepoSummary): string {
  return `https://${repo.host}/api/v4/projects/${encodeURIComponent(repo.fullName)}`;
}

export function createGitlabForgeRemoteAdapter(countDiffLines: CountDiffLinesFn): ForgeProviderRemoteAdapter {
  function mapMergeRequest(item: JsonObject): ForgeWorkItemSummary {
    const author = getJsonObject(item.author);
    const references = getJsonObject(item.references);
    const fullReference = getString(references?.full);
    const sourceRepository = fullReference ? fullReference.split("!")[0] ?? null : null;
    return {
      id: `gitlab-mr-${getNumber(item.iid) ?? 0}`,
      number: getNumber(item.iid) ?? 0,
      title: getString(item.title) ?? "",
      state: getString(item.state) ?? "",
      draft: getBoolean(item.draft) ?? getBoolean(item.work_in_progress) ?? false,
      author: getString(author?.username),
      sourceRepository,
      sourceBranch: getString(item.source_branch),
      targetBranch: getString(item.target_branch),
      updatedAt: getString(item.updated_at) ?? "",
      webUrl: getString(item.web_url) ?? ""
    };
  }

  function mapIssue(item: JsonObject): ForgeWorkItemSummary {
    const author = getJsonObject(item.author);
    const references = getJsonObject(item.references);
    const fullReference = getString(references?.full);
    const sourceRepository = fullReference ? fullReference.split("#")[0] ?? null : null;
    return {
      id: `gitlab-issue-${getNumber(item.iid) ?? 0}`,
      number: getNumber(item.iid) ?? 0,
      title: getString(item.title) ?? "",
      state: getString(item.state) ?? "",
      author: getString(author?.username),
      sourceRepository,
      sourceBranch: null,
      targetBranch: null,
      updatedAt: getString(item.updated_at) ?? "",
      webUrl: getString(item.web_url) ?? ""
    };
  }

  function mapComment(item: JsonObject): ForgeWorkItemComment {
    const author = getJsonObject(item.author);
    const body = getString(item.body) ?? "";
    return {
      id: `gitlab-note-${getNumber(item.id) ?? 0}`,
      author: getString(author?.username),
      authorAvatarUrl: getString(author?.avatar_url),
      body: normalizeGitlabCommentBody(body),
      createdAt: getString(item.created_at) ?? getString(item.updated_at) ?? new Date().toISOString(),
      path: null,
      oldLine: null,
      newLine: null
    };
  }

  function mapDiscussionComments(discussion: JsonObject): ForgeWorkItemComment[] {
    const threadId = getString(discussion.id) ?? `gitlab-discussion-${randomUUID()}`;
    const notes = getJsonObjectArray(discussion.notes);

    return notes.map((note) => {
      const author = getJsonObject(note.author);
      const position = getJsonObject(note.position);
      const path = getString(position?.new_path) ?? getString(position?.old_path);
      const body = getString(note.body) ?? "";
      return {
        id: `gitlab-discussion-note-${getNumber(note.id) ?? randomUUID()}`,
        author: getString(author?.username),
        authorAvatarUrl: getString(author?.avatar_url),
        body: normalizeGitlabCommentBody(body),
        createdAt: getString(note.created_at) ?? getString(note.updated_at) ?? new Date().toISOString(),
        threadId,
        path: path ?? null,
        oldLine: getNumber(position?.old_line),
        newLine: getNumber(position?.new_line)
      };
    });
  }

  function mapMergeRequestFileChange(item: JsonObject): ForgeWorkItemFileChange {
    const diff = getString(item.diff) ?? "";
    const oldPath = getString(item.old_path);
    const newPath = getString(item.new_path);
    return {
      id: `gitlab-mr-file-${newPath ?? oldPath ?? randomUUID()}`,
      path: newPath ?? oldPath ?? "",
      previousPath: oldPath && newPath && oldPath !== newPath ? oldPath : null,
      additions: countDiffLines(diff, "+"),
      deletions: countDiffLines(diff, "-"),
      diff: limitForgeDiffForTransport(diff)
    };
  }

  function mapPipeline(item: JsonObject): ForgeWorkflowRunSummary {
    const pipelineId = getNumber(item.id) ?? 0;
    const pipelineIid = getNumber(item.iid);
    return {
      id: `gitlab-pipeline-${pipelineId}`,
      name: pipelineIid ? `Pipeline #${pipelineIid}` : `Pipeline #${pipelineId}`,
      status: getString(item.status) ?? "unknown",
      conclusion: null,
      branch: getString(item.ref),
      event: getString(item.source),
      updatedAt: getString(item.updated_at) ?? getString(item.created_at) ?? new Date().toISOString(),
      webUrl: getString(item.web_url) ?? ""
    };
  }

  async function fetchOverviewForRepo(repo: ForgeRepoSummary, options: ForgeRequestOptions): Promise<ForgeOverview> {
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const headers = buildGitlabHeaders(options);
    const [mergeRequestsResponse, issuesResponse, pipelinesResponse] = await Promise.all([
      fetch(`${baseUrl}/merge_requests?state=opened&per_page=20`, { headers }),
      fetch(`${baseUrl}/issues?state=opened&per_page=20`, { headers }),
      fetch(`${baseUrl}/pipelines?per_page=10&order_by=updated_at&sort=desc`, { headers })
    ]);

    if (!mergeRequestsResponse.ok || !issuesResponse.ok || !pipelinesResponse.ok) {
      throw await readForgeResponseError("gitlab", mergeRequestsResponse, issuesResponse, pipelinesResponse);
    }

    const [mergeRequestsPayload, issuesPayload, pipelinesPayload] = await Promise.all([
      mergeRequestsResponse.json(),
      issuesResponse.json(),
      pipelinesResponse.json()
    ]);
    const mergeRequests = getJsonObjectArray(mergeRequestsPayload);
    const issues = getJsonObjectArray(issuesPayload);
    const pipelines = getJsonObjectArray(pipelinesPayload);

    return {
      repo,
      pullRequests: mergeRequests.map(mapMergeRequest),
      issues: issues.map(mapIssue),
      workflowRuns: pipelines.map(mapPipeline),
      gitlabUserMergeRequests: [],
      gitlabUserMergeRequestsErrorMessage: null,
      errorMessage: null,
      reconnectProvider: null
    };
  }

  async function fetchAttentionForRepo(repo: ForgeRepoSummary, options: ForgeRequestOptions): Promise<ForgeAttentionItem[]> {
    if (!options.gitlabToken?.trim()) return [];
    const headers = buildGitlabHeaders(options, true);
    const [mergeRequests, issuesResponse] = await Promise.all([
      fetchGitlabMergeRequestAttention(repo, headers),
      fetch(`${buildGitlabProjectBaseUrl(repo)}/issues?state=opened&scope=assigned_to_me&order_by=updated_at&per_page=5`, { headers })
    ]);
    if (!issuesResponse.ok) {
      throw await readForgeResponseError("gitlab", issuesResponse);
    }
    const issues = getJsonObjectArray(await issuesResponse.json());
    return [...mergeRequests, ...issues.map((item): ForgeAttentionItem => ({ kind: "issue", item: mapIssue(item), reasons: ["assigned"] }))];
  }

  async function fetchUserMergeRequests(host: string, options: ForgeRequestOptions): Promise<ForgeWorkItemSummary[]> {
    const gitlabToken = options.gitlabToken?.trim() ?? "";
    if (!gitlabToken) {
      return [];
    }

    const normalizedHost = normalizeGitlabHost(host);
    if (!normalizedHost) {
      throw new Error("GitLab host is not configured.");
    }

    const response = await fetch(
      `https://${normalizedHost}/api/v4/merge_requests?scope=created_by_me&state=opened&per_page=50&order_by=updated_at&sort=desc`,
      { headers: { "PRIVATE-TOKEN": gitlabToken } }
    );
    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
    }

    const payload = await response.json();
    const mergeRequests = getJsonObjectArray(payload);
    return mergeRequests.map((item) => {
      const projectId = getNumber(item.project_id) ?? 0;
      const iid = getNumber(item.iid) ?? 0;
      return {
        ...mapMergeRequest(item),
        id: `gitlab-global-mr-${projectId}-${iid}`
      };
    });
  }

  async function fetchWorkItemDetail(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    const headers = buildGitlabHeaders(options);
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const itemPath = kind === "pull_request" ? "merge_requests" : "issues";
    const fileChangesResponsePromise = kind === "pull_request"
      ? fetch(`${baseUrl}/merge_requests/${number}/changes`, { headers })
      : Promise.resolve<Response | null>(null);
    const discussionsResponsePromise = kind === "pull_request"
      ? fetch(`${baseUrl}/merge_requests/${number}/discussions?per_page=100`, { headers })
      : Promise.resolve<Response | null>(null);
    const [itemResponse, commentsResponse, fileChangesResponse] = await Promise.all([
      fetch(`${baseUrl}/${itemPath}/${number}`, { headers }),
      fetch(`${baseUrl}/${itemPath}/${number}/notes?per_page=50`, { headers }),
      fileChangesResponsePromise
    ]);
    const discussionsResponse = await discussionsResponsePromise;

    if (
      !itemResponse.ok ||
      !commentsResponse.ok ||
      (fileChangesResponse && !fileChangesResponse.ok) ||
      (discussionsResponse && !discussionsResponse.ok)
    ) {
      throw await readForgeResponseError("gitlab", itemResponse, commentsResponse, fileChangesResponse, discussionsResponse);
    }

    const [itemPayload, commentsPayload, fileChangesPayload, discussionsPayload] = await Promise.all([
      itemResponse.json(),
      commentsResponse.json(),
      fileChangesResponse ? fileChangesResponse.json() : Promise.resolve({}),
      discussionsResponse ? discussionsResponse.json() : Promise.resolve([])
    ]);
    const item = getJsonObject(itemPayload) ?? {};
    const comments = getJsonArray(commentsPayload);
    const discussions = getJsonObjectArray(discussionsPayload);
    const fileChanges = getJsonObjectArray(getJsonObject(fileChangesPayload)?.changes)
      .map(mapMergeRequestFileChange);
    const labels = getJsonArray(item.labels)
      .map((label) => getString(label))
      .filter((label): label is string => !!label);

    return {
      kind,
      item: kind === "pull_request" ? mapMergeRequest(item) : mapIssue(item),
      body: getString(item.description) ?? "",
      labels,
      changes: kind === "pull_request" ? fileChanges : [],
      comments: kind === "pull_request"
        ? discussions.flatMap((discussion) => mapDiscussionComments(discussion))
        : comments.map((comment) => mapComment(getJsonObject(comment) ?? {})),
      capabilities: {
        supportsInlineComments: kind === "pull_request"
      },
      canMerge: kind === "pull_request" && getString(item.state) === "opened",
      canClose: ["opened", "open", "reopened"].includes(getString(item.state) ?? ""),
      canReopen: getString(item.state) === "closed"
    };
  }

  async function fetchWorkflowRunDetailForRepo(
    repo: ForgeRepoSummary,
    runId: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowRunDetail> {
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const headers = buildGitlabHeaders(options);
    const [pipelineResponse, jobsResponse] = await Promise.all([
      fetch(`${baseUrl}/pipelines/${runId}`, { headers }),
      fetch(`${baseUrl}/pipelines/${runId}/jobs?include_retried=true&per_page=100`, { headers })
    ]);

    if (!pipelineResponse.ok || !jobsResponse.ok) {
      throw await readForgeResponseError("gitlab", pipelineResponse, jobsResponse);
    }

    const pipelinePayload = getJsonObject(await pipelineResponse.json()) ?? {};
    const jobsPayload = getJsonObjectArray(await jobsResponse.json());
    const jobs = jobsPayload.map((job) => ({
      id: String(getNumber(job.id) ?? randomUUID()),
      name: getString(job.name) ?? getString(job.stage) ?? "Unnamed job",
      status: getString(job.status) ?? "unknown",
      conclusion: null,
      startedAt: getString(job.started_at),
      completedAt: getString(job.finished_at),
      webUrl: getString(job.web_url),
      steps: []
    }));
    const pipelineIid = getNumber(pipelinePayload.iid);

    return {
      id: getNumber(pipelinePayload.id) ?? runId,
      name: pipelineIid ? `Pipeline #${pipelineIid}` : `Pipeline #${runId}`,
      status: getString(pipelinePayload.status) ?? "unknown",
      conclusion: null,
      branch: getString(pipelinePayload.ref),
      event: getString(pipelinePayload.source),
      createdAt: getString(pipelinePayload.created_at) ?? new Date().toISOString(),
      updatedAt: getString(pipelinePayload.updated_at) ?? getString(pipelinePayload.created_at) ?? new Date().toISOString(),
      webUrl: getString(pipelinePayload.web_url) ?? "",
      jobs
    };
  }

  async function fetchWorkflowJobLogForRepo(
    repo: ForgeRepoSummary,
    jobId: string,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowJobLog> {
    assertWorkflowJobId(jobId);
    const response = await fetch(`${buildGitlabProjectBaseUrl(repo)}/jobs/${jobId}/trace`, { headers: buildGitlabHeaders(options) });
    if (response.status === 404) {
      return { state: "unavailable", jobId, message: "GitLab has no log for this job yet." };
    }
    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
    }
    return { state: "ready", jobId, sections: parseGitlabJobLog(jobId, await response.text()) };
  }

  async function performWorkItemActionForRepo(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ): Promise<void> {
    const headers = buildGitlabHeaders(options, true);
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    let response: Response;
    if (action === "merge") {
      if (kind !== "pull_request") {
        throw new Error("Only merge requests can be merged.");
      }
      response = await fetch(`${baseUrl}/merge_requests/${number}/merge`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ merge_when_pipeline_succeeds: false, should_remove_source_branch: false })
      });
    } else {
      const itemPath = kind === "pull_request" ? "merge_requests" : "issues";
      response = await fetch(`${baseUrl}/${itemPath}/${number}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ state_event: action === "close" ? "close" : "reopen" })
      });
    }

    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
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
    const headers = buildGitlabHeaders(options, true);
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const itemPath = kind === "pull_request" ? "merge_requests" : "issues";
    const inlineTarget = payload.inlineTarget ?? null;
    if (kind === "pull_request" && inlineTarget) {
      const target = normalizeInlineCommentTarget(inlineTarget);
      const mrResponse = await fetch(`${baseUrl}/merge_requests/${number}`, { headers });
      if (!mrResponse.ok) {
        throw await readForgeResponseError("gitlab", mrResponse);
      }
      const mrPayload = getJsonObject(await mrResponse.json()) ?? {};
      const diffRefs = getJsonObject(mrPayload.diff_refs);
      const baseSha = getString(diffRefs?.base_sha);
      const headSha = getString(diffRefs?.head_sha);
      const startSha = getString(diffRefs?.start_sha) ?? baseSha;
      if (!baseSha || !headSha || !startSha) {
        throw new Error("GitLab merge request diff refs are unavailable for inline comments.");
      }

      const discussionResponse = await fetch(`${baseUrl}/merge_requests/${number}/discussions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          body: trimmedBody,
          position: {
            position_type: "text",
            base_sha: baseSha,
            start_sha: startSha,
            head_sha: headSha,
            old_path: target.path,
            new_path: target.path,
            old_line: target.hasOldLine ? target.oldLine : null,
            new_line: target.hasNewLine ? target.newLine : null
          }
        })
      });
      if (!discussionResponse.ok) {
        throw await readForgeResponseError("gitlab", discussionResponse);
      }
      return;
    }

    const response = await fetch(`${baseUrl}/${itemPath}/${number}/notes`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: trimmedBody })
    });

    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
    }
  }

  async function createPullRequestForRepo(
    repo: ForgeRepoSummary,
    sourceBranch: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    validatePullRequestInput(sourceBranch, payload);
    const headers = buildGitlabHeaders(options, true);
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const response = await fetch(`${baseUrl}/merge_requests`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: payload.draft ? `Draft: ${payload.title.trim()}` : payload.title.trim(),
        description: payload.body.trim(),
        source_branch: sourceBranch,
        target_branch: payload.baseBranch.trim()
      })
    });

    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
    }

    const item = getJsonObject(await response.json()) ?? {};
    const number = getNumber(item.iid);
    if (!number) {
      throw new Error("GitLab merge request number is unavailable.");
    }
    return fetchWorkItemDetail(repo, "pull_request", number, options);
  }

  async function createIssueForRepo(
    repo: ForgeRepoSummary,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    const validated = validateIssueInput(payload);
    const headers = buildGitlabHeaders(options, true);
    const baseUrl = buildGitlabProjectBaseUrl(repo);
    const response = await fetch(`${baseUrl}/issues`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: validated.title,
        description: validated.body,
        ...(validated.labels.length ? { labels: validated.labels.join(",") } : {})
      })
    });

    if (!response.ok) {
      throw await readForgeResponseError("gitlab", response);
    }

    const item = getJsonObject(await response.json()) ?? {};
    const number = getNumber(item.iid);
    if (!number) {
      throw new Error("GitLab issue number is unavailable.");
    }
    return fetchWorkItemDetail(repo, "issue", number, options);
  }

  return {
    fetchOverviewForRepo,
    fetchAttentionForRepo,
    fetchUserMergeRequests,
    fetchBranchPullRequestStatusForRepo: async () => null,
    fetchWorkItemDetail,
    fetchWorkflowRunDetailForRepo,
    fetchWorkflowJobLogForRepo,
    performWorkItemActionForRepo,
    addWorkItemCommentForRepo,
    createPullRequestForRepo,
    createIssueForRepo
  };
}
