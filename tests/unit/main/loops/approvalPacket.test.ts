import { MANUAL_TRIGGER_FIELDS } from "@shared/loops/triggers";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { applyApprovedDocumentEdits, buildApprovalPacket } from "@main/loops/approvalPacket";
import type { LoopIteration, LoopRun, LoopRunRole } from "@shared/appTypes";

function makeRun(worktreePath: string, reviewFiles?: string[]): { run: LoopRun; role: LoopRunRole; iteration: LoopIteration } {
  const workRole: LoopRunRole = {
    roleId: "draft",
    kind: "writer",
    name: "Draft writer",
    toolId: "claude",
    model: null,
    instructions: "Write the announcement."
  };
  const approvalRole: LoopRunRole = {
    roleId: "sign-off",
    kind: "approval",
    name: "Marketing sign-off",
    toolId: "",
    model: null,
    instructions: "Verify tone, facts, and links before publishing.",
    approval: {
      approver: { kind: "role", role: "admin" },
      ...(reviewFiles ? { reviewFiles } : {})
    }
  };
  const iteration: LoopIteration = {
    number: 1,
    startedAt: "2026-12-11T10:00:00.000Z",
    completedAt: null,
    results: [
      {
        roleId: "draft",
        outcome: "complete",
        summary: "## Release Highlights\n\n- Added team approvals\n- Added Markdown previews",
        completedAt: "2026-12-11T10:02:00.000Z",
        reviewFiles: ["drafts/announcement.md", "../outside.txt", "/etc/passwd", "bin/image.png"],
        links: [
          { label: "Staging preview", url: "https://preview.withnora.run/release" },
          { label: "Bad link", url: "javascript:alert(1)" }
        ]
      }
    ]
  };
  const run: LoopRun = {
    id: "run-1",
    projectId: "proj-1",
    definitionId: "loop-1",
    definition: {
      id: "loop-1",
      projectId: "proj-1",
      name: "Launch comms",
      description: "", goalHint: "", defaultGoal: "",
      stages: [
        { id: "draft", kind: "writer", name: "Draft writer", toolId: "claude", model: null, instructions: "Write the announcement." },
        { id: "sign-off", kind: "approval", name: "Marketing sign-off", toolId: "", model: null, instructions: approvalRole.instructions, approval: approvalRole.approval }
      ],
      limits: { maxIterations: 3, maxDurationMs: 600_000, roleTimeoutMs: 120_000 },
      ...MANUAL_TRIGGER_FIELDS,
      createdAt: "2026-12-11T09:00:00.000Z",
      updatedAt: "2026-12-11T09:00:00.000Z"
    },
    objective: "Publish the Q4 release announcement",
    specPath: null,
    taskPath: null,
    handoffPath: null,
    limits: { maxIterations: 3, maxDurationMs: 600_000, roleTimeoutMs: 120_000 },
    status: "running",
    stopReason: null,
    sessionId: null,
    worktreeId: null,
    worktreePath,
    outputLog: "",
    outputEvents: [],
    roles: [workRole, approvalRole],
    iterations: [iteration],
    events: [],
    activeRoleId: null,
    activeToken: null,
    createdAt: "2026-12-11T10:00:00.000Z",
    startedAt: "2026-12-11T10:00:00.000Z",
    updatedAt: "2026-12-11T10:02:00.000Z",
    completedAt: null
  };
  return { run, role: approvalRole, iteration };
}

describe("approval packet builder", () => {
  it("builds structured Markdown and attaches confined text files and safe links only", async (t) => {
    const tempParent = await fs.mkdtemp(path.join(os.tmpdir(), "nora-approval-packet-"));
    t.after(() => fs.rm(tempParent, { recursive: true, force: true }));
    const worktree = path.join(tempParent, "repo");
    await fs.mkdir(path.join(worktree, "drafts"), { recursive: true });
    await fs.mkdir(path.join(worktree, "bin"), { recursive: true });
    await fs.writeFile(path.join(tempParent, "outside.txt"), "top secret outside repo", "utf8");
    await fs.writeFile(path.join(worktree, "CHANGELOG.md"), "# Changelog\n\n- Team approvals\n", "utf8");
    await fs.writeFile(path.join(worktree, "drafts", "announcement.md"), "# Q4 Launch\n\nWelcome teams!\n", "utf8");
    await fs.writeFile(path.join(worktree, "bin", "image.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));

    const { run, role, iteration } = makeRun(worktree, ["CHANGELOG.md"]);
    const packet = await buildApprovalPacket({ run, role, iteration, worktreePath: worktree });

    assert.equal(packet.title, "Launch comms: Marketing sign-off");
    assert.match(packet.message, /Verify tone, facts, and links/);
    assert.match(packet.message, /\*\*Objective:\*\* Publish the Q4 release announcement/);
    assert.match(packet.message, /### Draft writer/);
    assert.match(packet.message, /Added Markdown previews/);

    // Expect CHANGELOG.md (configured), drafts/announcement.md (stage-reported), and safe https link.
    // Traversal (../outside.txt), absolute path (/etc/passwd), binary file, and javascript: link must all be skipped.
    assert.equal(packet.attachments.length, 3);
    assert.deepEqual(packet.attachments[0], {
      kind: "document",
      title: "CHANGELOG.md",
      content: "# Changelog\n\n- Team approvals",
      path: "CHANGELOG.md"
    });
    assert.deepEqual(packet.attachments[1], {
      kind: "document",
      title: "announcement.md",
      content: "# Q4 Launch\n\nWelcome teams!",
      path: "drafts/announcement.md"
    });
    assert.deepEqual(packet.attachments[2], {
      kind: "link",
      label: "Staging preview",
      url: "https://preview.withnora.run/release"
    });

    // Approver edits write back strictly inside the worktree and ignore traversal or missing files.
    const applied = await applyApprovedDocumentEdits(worktree, [
      { path: "drafts/announcement.md", content: "# Q4 Launch\n\nApproved and polished!\n" },
      { path: "../outside.txt", content: "tampered" },
      { path: "does-not-exist.md", content: "should not create" }
    ]);
    assert.deepEqual(applied, ["drafts/announcement.md"]);
    assert.equal(await fs.readFile(path.join(worktree, "drafts", "announcement.md"), "utf8"), "# Q4 Launch\n\nApproved and polished!\n");
    assert.equal(await fs.readFile(path.join(tempParent, "outside.txt"), "utf8"), "top secret outside repo");
  });
});
