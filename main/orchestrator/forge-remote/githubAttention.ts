import type { ForgeRepoSummary, ForgeWorkItemSummary } from "@shared/appTypes";
import type { ForgeAttentionItem, ForgeAttentionReason } from "../../types/forgeTriage.types";
import { getBoolean, getJsonObject, getJsonObjectArray, getNumber, getString, type JsonObject } from "../../jsonValue";
import { requestForgeGraphql } from "./graphqlRequest";

const QUERY = `query($reviews: String!, $issues: String!, $own: String!) {
  reviews: search(type: ISSUE, first: 5, query: $reviews) { nodes { ...pr } }
  issues: search(type: ISSUE, first: 5, query: $issues) {
    nodes { ... on Issue { number title state updatedAt url author { login } } }
  }
  own: search(type: ISSUE, first: 10, query: $own) {
    nodes {
      ...pr
      ... on PullRequest {
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
        reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login } } } }
        latestOpinionatedReviews(first: 20) { nodes { state author { login } } }
      }
    }
  }
}
fragment pr on PullRequest { number title state isDraft updatedAt url author { login } headRefName baseRefName }`;

const nodes = (value: unknown): JsonObject[] => getJsonObjectArray(getJsonObject(value)?.nodes);
const login = (value: unknown): string | null => getString(getJsonObject(value)?.login);

function mapItem(item: JsonObject, kind: "pr" | "issue"): ForgeWorkItemSummary {
  const number = getNumber(item.number) ?? 0;
  return {
    id: `github-${kind}-${number}`,
    number,
    title: getString(item.title) ?? "",
    state: (getString(item.state) ?? "").toLowerCase(),
    ...(kind === "pr" && { draft: getBoolean(item.isDraft) === true }),
    author: login(item.author),
    sourceRepository: null,
    sourceBranch: getString(item.headRefName),
    targetBranch: getString(item.baseRefName),
    updatedAt: getString(item.updatedAt) ?? "",
    webUrl: getString(item.url) ?? ""
  };
}

function ownPullRequestReasons(item: JsonObject): ForgeAttentionReason[] {
  const reasons: ForgeAttentionReason[] = [];
  // Asking someone to review again means the ball is back in their court.
  const reRequested = new Set(nodes(item.reviewRequests).map((request) => login(request.requestedReviewer)).filter(Boolean));
  if (nodes(item.latestOpinionatedReviews).some((review) => review.state === "CHANGES_REQUESTED" && !reRequested.has(login(review.author)))) {
    reasons.push("changes-requested");
  }
  const checks = getJsonObject(getJsonObject(nodes(item.commits)[0]?.commit)?.statusCheckRollup);
  if (checks?.state === "FAILURE" || checks?.state === "ERROR") reasons.push("ci-failed");
  return reasons;
}

export async function fetchGithubAttention(repo: ForgeRepoSummary, headers: Record<string, string>): Promise<ForgeAttentionItem[]> {
  const scope = `repo:${repo.fullName} is:open sort:updated-desc`;
  const data = await requestForgeGraphql("github", "https://api.github.com/graphql", headers, QUERY, {
    reviews: `${scope} is:pr draft:false review-requested:@me`,
    issues: `${scope} is:issue assignee:@me`,
    own: `${scope} is:pr author:@me`
  });
  return [
    ...nodes(data.reviews).map((item): ForgeAttentionItem => ({ kind: "pull_request", item: mapItem(item, "pr"), reasons: ["review-requested"] })),
    ...nodes(data.own).map((item): ForgeAttentionItem => ({ kind: "pull_request", item: mapItem(item, "pr"), reasons: ownPullRequestReasons(item) })),
    ...nodes(data.issues).map((item): ForgeAttentionItem => ({ kind: "issue", item: mapItem(item, "issue"), reasons: ["assigned"] }))
  ].filter(({ reasons }) => reasons.length > 0);
}
