import assert from "node:assert/strict";
import test from "node:test";
import { reconcileDocumentWorkspaces } from "@/components/app/logic/thread-workspace/submission";
import type { ThreadDocument, ThreadLayout } from "@/components/app/types/thread-workspace/state.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

function makeWorkspace(id: string, kind: NativeWorkspace["kind"]): NativeWorkspace {
  return {
    id,
    name: kind === "personal" ? "Personal" : "Repo",
    kind,
    workspace: {
      projectId: id,
      environmentId: "local",
      checkoutId: `checkout:${id}`,
      path: `/tmp/${id}`,
      branch: kind === "repository" ? "main" : "",
      access: "write",
      versionControl: kind === "repository" ? "git" : "none"
    }
  };
}

function makeSummary(id: string, projectId: string): ConversationSummary {
  return {
    conversation: {
      id,
      title: "Thread",
      parentId: null,
      workspace: makeWorkspace(projectId, "repository").workspace,
      provider: { kind: "claude", instanceId: "local", connection: "subscription", model: "opus", reasoning: null, permissionPolicy: "on-request" },
      role: null,
      nativeConversationId: null,
      archivedAt: null,
      queuePaused: false,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z"
    },
    latestRun: null,
    queuedCount: 0,
    pendingRequestCount: 0
  };
}

function makeDoc(overrides: Partial<ThreadDocument> & Pick<ThreadDocument, "id" | "workspaceId" | "target">): ThreadDocument {
  return {
    role: null,
    provider: { kind: "claude", instanceId: "local", connection: "subscription", model: "opus", reasoning: null, permissionPolicy: "on-request" },
    text: "",
    pending: null,
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides
  };
}

test("reconcileDocumentWorkspaces remaps legacy native UUIDs and personal:local on open tabs, drafts, and focus", () => {
  const workspaces = [makeWorkspace("personal-1111aaaa", "personal"), makeWorkspace("repo-2222bbbb", "repository")];
  const summaries = [makeSummary("conv-repo", "repo-2222bbbb")];
  const layout: ThreadLayout = {
    version: 1,
    environmentId: "local",
    focusedWorkspaceId: "legacy-repo-uuid",
    activeId: "doc-repo-thread",
    documents: [
      makeDoc({ id: "doc-repo-thread", workspaceId: "legacy-repo-uuid", target: { kind: "thread", conversationId: "conv-repo" } }),
      makeDoc({ id: "doc-repo-draft", workspaceId: "legacy-repo-uuid", target: { kind: "draft" }, text: "unsent draft" }),
      makeDoc({ id: "doc-personal-draft", workspaceId: "personal:local", target: { kind: "draft" }, text: "personal note" })
    ],
    openIds: ["doc-repo-thread", "doc-repo-draft", "doc-personal-draft"],
    pinnedThreadIds: []
  };

  const reconciled = reconcileDocumentWorkspaces(layout, summaries, workspaces);
  assert.ok(reconciled);
  assert.equal(reconciled.focusedWorkspaceId, "repo-2222bbbb");
  assert.deepEqual(
    reconciled.documents.map((doc) => [doc.id, doc.workspaceId]),
    [
      ["doc-repo-thread", "repo-2222bbbb"],
      ["doc-repo-draft", "repo-2222bbbb"],
      ["doc-personal-draft", "personal-1111aaaa"]
    ]
  );

  // Idempotent on second run.
  assert.equal(reconcileDocumentWorkspaces(reconciled, summaries, workspaces), null);
});
