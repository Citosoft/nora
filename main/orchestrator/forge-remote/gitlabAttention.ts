import type { ForgeRepoSummary, ForgeWorkItemSummary } from "@shared/appTypes";
import type { ForgeAttentionItem, ForgeAttentionReason } from "../../types/forgeTriage.types";
import { getBoolean, getJsonObject, getJsonObjectArray, getString, type JsonObject } from "../../jsonValue";
import { requestForgeGraphql } from "./graphqlRequest";

const QUERY = `query($path: String!) {
  currentUser {
    username
    reviewRequestedMergeRequests(state: opened, projectPath: $path, first: 10) { nodes { ...mr } }
    authoredMergeRequests(state: opened, projectPath: $path, first: 10) { nodes { ...mr headPipeline { status } } }
  }
}
fragment mr on MergeRequest {
  iid title state draft updatedAt webUrl sourceBranch targetBranch
  author { username }
  reviewers { nodes { username mergeRequestInteraction { reviewState } } }
}`;

/** A reviewer in one of these states still owes a review; the others have already responded. */
const REVIEW_OUTSTANDING = new Set(["UNREVIEWED", "REVIEW_STARTED"]);

const nodes = (value: unknown): JsonObject[] => getJsonObjectArray(getJsonObject(value)?.nodes);

function mapMergeRequest(item: JsonObject): ForgeWorkItemSummary {
  // GraphQL returns `iid` as a string, unlike the REST API.
  const number = Number(getString(item.iid)) || 0;
  return {
    id: `gitlab-mr-${number}`,
    number,
    title: getString(item.title) ?? "",
    state: getString(item.state) ?? "",
    draft: getBoolean(item.draft) === true,
    author: getString(getJsonObject(item.author)?.username),
    sourceRepository: null,
    sourceBranch: getString(item.sourceBranch),
    targetBranch: getString(item.targetBranch),
    updatedAt: getString(item.updatedAt) ?? "",
    webUrl: getString(item.webUrl) ?? ""
  };
}

function reviewStates(item: JsonObject, username?: string | null): Array<string | null> {
  return nodes(item.reviewers)
    .filter((reviewer) => !username || reviewer.username === username)
    .map((reviewer) => getString(getJsonObject(reviewer.mergeRequestInteraction)?.reviewState));
}

function ownMergeRequestReasons(item: JsonObject): ForgeAttentionReason[] {
  const reasons: ForgeAttentionReason[] = [];
  if (reviewStates(item).includes("REQUESTED_CHANGES")) reasons.push("changes-requested");
  if (getJsonObject(item.headPipeline)?.status === "FAILED") reasons.push("ci-failed");
  return reasons;
}

export async function fetchGitlabMergeRequestAttention(repo: ForgeRepoSummary, headers: Record<string, string>): Promise<ForgeAttentionItem[]> {
  const data = await requestForgeGraphql("gitlab", `https://${repo.host}/api/graphql`, headers, QUERY, { path: repo.fullName });
  const user = getJsonObject(data.currentUser);
  const username = getString(user?.username);
  const reviews = nodes(user?.reviewRequestedMergeRequests).filter((item) => getBoolean(item.draft) !== true
    && reviewStates(item, username).some((state) => state !== null && REVIEW_OUTSTANDING.has(state)));
  return [
    ...reviews.map((item): ForgeAttentionItem => ({ kind: "pull_request", item: mapMergeRequest(item), reasons: ["review-requested"] })),
    ...nodes(user?.authoredMergeRequests).map((item): ForgeAttentionItem => ({
      kind: "pull_request", item: mapMergeRequest(item), reasons: ownMergeRequestReasons(item)
    }))
  ].filter(({ reasons }) => reasons.length > 0);
}
