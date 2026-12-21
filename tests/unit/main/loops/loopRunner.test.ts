import assert from "node:assert/strict";
import test from "node:test";
import { loopFixture, until, workflowResult, stage, definition } from "./fixture";

const prepared = { worktreePath: "/tmp/workflow", worktreeId: "tree", sessionId: "session" };

test("workflow stages execute in threads, retain output and broadcast saved definitions", async (t) => {
  const f = loopFixture(); t.after(() => f.runner.dispose());
  const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "completed");
  assert.ok(f.runs.get(run.id)?.roles[0].conversationId);
  assert.ok(f.runs.get(run.id)?.outputEvents.some((event) => event.kind === "result"));
  const next = await f.start();
  await until(() => f.runs.get(next.id)?.status === "completed");
  assert.notEqual(f.branches[0], f.branches[1]);
  const saved = await f.runner.saveDefinition({ projectId: "project", definition: { ...f.definition, name: "Renamed" } });
  assert.deepEqual(f.broadcasts, [saved]);
});

test("polling a live setup does not report an orphaned workflow", async (t) => {
  let release = () => {};
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  const f = loopFixture({ prepareWorktree: async () => { await waiting; return prepared; } });
  t.after(() => f.runner.dispose());
  const starting = f.start();
  await until(() => f.runs.size > 0);
  const id = [...f.runs.keys()][0];
  assert.equal((await f.runner.getRun("project", id))?.status, "preparing");
  assert.equal((await f.runner.listRuns("project"))[0].status, "preparing");
  release(); await starting;
  await until(() => f.runs.get(id)?.status === "completed");
});

for (const phase of ["checkout", "threads"] as const) {
  test(`cancelling during ${phase} preparation never launches a stage`, async (t) => {
    let release = () => {}, preparing = false, turns = 0;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const f = loopFixture({
      prepareWorktree: async () => { if (phase === "checkout") { preparing = true; await waiting; } return prepared; },
      prepare: async (run) => { if (phase === "threads") { preparing = true; await waiting; } return run.roles; },
      execute: async () => { turns++; throw new Error("Must never execute"); }
    });
    t.after(() => f.runner.dispose());
    const starting = f.start(); await until(() => preparing);
    const id = [...f.runs.keys()][0];
    assert.equal((await f.runner.cancelRun("project", id)).status, "cancelled");
    release(); await starting;
    assert.equal(f.runs.get(id)?.status, "cancelled");
    assert.equal(turns, 0);
    assert.equal(f.runs.get(id)?.activeRoleId, null);
  });
}

for (const status of ["failed", "interrupted", "timed-out"] as const) {
  test(`a ${status} thread cannot complete a stage even with a recorded stage result`, async (t) => {
    const f = loopFixture({ execute: async ({ prompt }) => ({ status, ...workflowResult(prompt), failure: "Runtime did not succeed" }) });
    t.after(() => f.runner.dispose());
    const run = await f.start(); await until(() => f.runs.get(run.id)?.status === "paused");
    assert.equal(f.runs.get(run.id)?.iterations[0].results.length, 0);
    assert.match(f.runs.get(run.id)?.stopReason ?? "", /Runtime did not succeed/);
  });
}

test("turn deadlines are bounded by the remaining total runtime", async (t) => {
  let timeout = 0;
  const f = loopFixture({ execute: async ({ prompt, timeoutMs }) => {
    timeout = timeoutMs; return { status: "completed", ...workflowResult(prompt), failure: null };
  } }); t.after(() => f.runner.dispose());
  const run = await f.start(); await until(() => f.runs.get(run.id)?.status === "completed");
  assert.ok(timeout > 0 && timeout <= 300_000);
  assert.ok(timeout < f.definition.limits.roleTimeoutMs);
});

test("a result returned after the total deadline cannot complete a run", async (t) => {
  const f = loopFixture({ nowIso: () => new Date(Date.now() - 299_950).toISOString(), execute: async ({ prompt }) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 75));
    return { status: "completed", ...workflowResult(prompt), failure: null };
  } }); t.after(() => f.runner.dispose());
  const run = await f.start(); await until(() => f.runs.get(run.id)?.status === "paused");
  assert.match(f.runs.get(run.id)?.stopReason ?? "", /duration limit/);
});

test("pausing an intermediate thread resumes there without repeating accepted stages", async (t) => {
  let calls = 0, aborted = false;
  const f = loopFixture({ definition: definition([stage("implement"), stage("qa"), stage("review", "reviewer")]),
    execute: async ({ prompt, signal }) => {
      calls++;
      if (calls === 2) {
        await new Promise<void>((resolve) => { signal.addEventListener("abort", () => { aborted = true; resolve(); }, { once: true }); if (signal.aborted) resolve(); });
        return { status: "interrupted", output: "", failure: null };
      }
      return { status: "completed", ...workflowResult(prompt, calls === 4 ? "approve" : "complete"), failure: null };
    } }); t.after(() => f.runner.dispose());
  const run = await f.start(); await until(() => calls === 2);
  await f.runner.pauseRun("project", run.id); await until(() => f.runs.get(run.id)?.status === "paused");
  assert.ok(aborted);
  await f.runner.resumeRun("project", run.id); await until(() => f.runs.get(run.id)?.status === "completed");
  assert.equal(calls, 4);
  assert.equal(f.runs.get(run.id)?.iterations.length, 1);
  assert.equal((await f.runner.cancelRun("project", run.id)).status, "completed");
});

test("deleting a live run is refused and deleting a stopped run succeeds", async (t) => {
  const f = loopFixture(); t.after(() => f.runner.dispose());
  const run = await f.start(); await until(() => f.runs.get(run.id)?.status === "completed");
  await f.store.saveRun({ ...f.runs.get(run.id)!, status: "running" });
  await assert.rejects(f.runner.deleteRun("project", run.id), /Pause or cancel/);
  await f.store.saveRun({ ...f.runs.get(run.id)!, status: "paused" });
  await f.runner.deleteRun("project", run.id);
  assert.equal(f.runs.get(run.id), undefined);
});

test("stage reports are scoped to the active thread and attempt and cannot advance before native completion", async (t) => {
  let finish = () => {};
  let entered = false;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const f = loopFixture({ execute: async () => { entered = true; await pending; return { status: "completed", output: "Done", failure: null }; } });
  t.after(() => f.runner.dispose());
  const run = await f.start(); await until(() => entered);
  const live = f.runs.get(run.id); assert.ok(live?.activeToken && live.activeRoleId && live.roles[0].conversationId);
  const report = { projectId: live.projectId, runId: live.id, roleId: live.activeRoleId, conversationId: live.roles[0].conversationId,
    attemptId: live.activeToken, outcome: "complete" as const, summary: "Verified" };
  await assert.rejects(f.runner.reportStage({ ...report, attemptId: "stale" }), /no longer active/);
  await assert.rejects(f.runner.reportStage({ ...report, conversationId: "other-thread" }), /another workflow thread/);
  await assert.rejects(f.runner.reportStage({ ...report, outcome: "approve" }), /invalid outcome/);
  await f.runner.reportStage(report);
  await f.runner.reportStage(report);
  await assert.rejects(f.runner.reportStage({ ...report, summary: "Different result" }), /already reported/);
  assert.equal(f.runs.get(run.id)?.status, "running");
  assert.equal(f.runs.get(run.id)?.iterations[0].results.length, 0);
  finish(); await until(() => f.runs.get(run.id)?.status === "completed");
  await assert.rejects(f.runner.reportStage(report), /no longer active/);
});

test("text result tags cannot finish a stage without its MCP report", async (t) => {
  const f = loopFixture({ execute: async () => ({ status: "completed", output: '<nora-loop-result outcome="complete">done</nora-loop-result>', failure: null }) });
  t.after(() => f.runner.dispose()); const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "paused");
  assert.match(f.runs.get(run.id)?.stopReason ?? "", /report_workflow_stage/);
});

test("approval stage waits for organisation decision, handles rejection rework, and completes on approval", async (t) => {
  let workTurns = 0;
  let approvalCalls = 0;
  const f = loopFixture({
    definition: definition([
      stage("implement"),
      {
        id: "sign-off",
        kind: "approval",
        name: "Sign-off",
        toolId: "",
        model: null,
        instructions: "Confirm release notes.",
        reworkStageId: "implement",
        approval: { approver: { kind: "role", role: "admin" }, expiresInHours: 48 }
      }
    ]),
    execute: async ({ prompt }) => {
      workTurns += 1;
      return { status: "completed", ...workflowResult(prompt, "complete", `Draft ${workTurns}`), failure: null };
    },
    orgApprovals: {
      async requestApproval(input) {
        approvalCalls += 1;
        return {
          server: "https://teams.withnora.run",
          orgId: "org_1234567890abcdef",
          orgName: "Acme Corp",
          approval: {
            id: `apr_1234567890abcde${approvalCalls}`,
            title: input.title,
            message: input.message,
            requestedBy: "user_alice",
            approver: input.approver,
            source: input.source,
            attachments: input.attachments ? [...input.attachments] : [],
            status: "pending",
            createdAt: "2026-12-11T10:00:00.000Z",
            expiresAt: "2026-12-13T10:00:00.000Z",
            response: null
          }
        };
      },
      async waitForApproval(_server, _orgId, approvalId) {
        const firstPass = approvalId.endsWith("1");
        return {
          id: approvalId,
          title: "Delivery: Sign-off",
          message: "Confirm release notes.",
          requestedBy: "user_alice",
          approver: { kind: "role", role: "admin" },
          source: { kind: "workflow", workflowName: "Delivery", runId: "run", stageId: "sign-off" },
          attachments: [],
          status: firstPass ? "rejected" : "approved",
          createdAt: "2026-12-11T10:00:00.000Z",
          expiresAt: "2026-12-13T10:00:00.000Z",
          response: {
            decision: firstPass ? "rejected" : "approved",
            comment: firstPass ? "Add migration notes" : "Ready to ship",
            respondedBy: "user_bob",
            respondedAt: "2026-12-11T10:05:00.000Z"
          }
        };
      },
      async cancelApproval() {}
    }
  });
  t.after(() => f.runner.dispose());
  const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "completed");
  assert.equal(workTurns, 2);
  assert.equal(approvalCalls, 2);
  const final = f.runs.get(run.id);
  assert.equal(final?.pendingApproval, null);
  assert.equal(final?.iterations.length, 2);
  assert.match(final?.iterations[0]?.results[1]?.summary ?? "", /Add migration notes/);
  assert.match(final?.iterations[1]?.results[1]?.summary ?? "", /Ready to ship/);
});

test("cancelling a run while waiting for organisation approval cancels the approval on the server", async (t) => {
  const cancelledIds: string[] = [];
  let waiting = false;
  const f = loopFixture({
    definition: definition([
      stage("implement"),
      {
        id: "sign-off",
        kind: "approval",
        name: "Sign-off",
        toolId: "",
        model: null,
        instructions: "Confirm release.",
        approval: { approver: { kind: "role", role: "admin" } }
      }
    ]),
    orgApprovals: {
      async requestApproval(input) {
        return {
          server: "https://teams.withnora.run",
          orgId: "org_1234567890abcdef",
          orgName: "Acme Corp",
          approval: {
            id: "apr_cancel1234567890",
            title: input.title,
            message: input.message,
            requestedBy: "user_alice",
            approver: input.approver,
            source: input.source,
            attachments: input.attachments ? [...input.attachments] : [],
            status: "pending",
            createdAt: "2026-12-11T10:00:00.000Z",
            expiresAt: "2026-12-13T10:00:00.000Z",
            response: null
          }
        };
      },
      waitForApproval(_server, _orgId, _approvalId, signal) {
        waiting = true;
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        });
      },
      async cancelApproval(_server, _orgId, approvalId) {
        cancelledIds.push(approvalId);
      }
    }
  });
  t.after(() => f.runner.dispose());
  const run = await f.start();
  await until(() => waiting && f.runs.get(run.id)?.pendingApproval?.approvalId === "apr_cancel1234567890");
  const stopped = await f.runner.cancelRun("project", run.id);
  assert.equal(stopped.status, "cancelled");
  assert.equal(stopped.pendingApproval, null);
  assert.ok(cancelledIds.includes("apr_cancel1234567890"));
});

test("disposing preserves a pending approval and restarting re-attaches without hitting duration limits", async (t) => {
  const cancelledIds: string[] = [];
  let requestCalls = 0;
  let waitingFirst = false;
  let settleAfterRestart = false;
  let prepareCallsAfterRestart = 0;
  let publishTurns = 0;

  const workflowDef = definition([
    stage("implement"),
    {
      id: "sign-off",
      kind: "approval",
      name: "Sign-off",
      toolId: "",
      model: null,
      instructions: "Confirm release.",
      approval: { approver: { kind: "role", role: "admin" } }
    },
    stage("publish")
  ]);

  // First session: starts normally, finishes Stage 1, and pauses on Stage 2 (org approval).
  const first = loopFixture({
    definition: workflowDef,
    execute: async ({ prompt }) => ({ status: "completed", ...workflowResult(prompt, "complete", "Draft ready"), failure: null }),
    orgApprovals: {
      async requestApproval(input) {
        requestCalls += 1;
        return {
          server: "https://teams.withnora.run",
          orgId: "org_1234567890abcdef",
          orgName: "Acme Corp",
          approval: {
            id: "apr_restart123456789",
            title: input.title,
            message: input.message,
            requestedBy: "user_alice",
            approver: input.approver,
            source: input.source,
            attachments: [],
            status: "pending",
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
            response: null
          }
        };
      },
      waitForApproval(_server, _orgId, _approvalId, signal) {
        waitingFirst = true;
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("disposed")), { once: true });
        });
      },
      async cancelApproval(_server, _orgId, approvalId) {
        cancelledIds.push(approvalId);
      }
    }
  });

  const started = await first.start();
  await until(() => waitingFirst && first.runs.get(started.id)?.pendingApproval?.approvalId === "apr_restart123456789");

  // Simulate quitting Nora: must NOT cancel the server approval and must keep the run persisted as running + pendingApproval.
  first.runner.dispose();
  await new Promise<void>((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(cancelledIds, []);
  const persisted = first.runs.get(started.id);
  assert.equal(persisted?.status, "running");
  assert.equal(persisted?.pendingApproval?.approvalId, "apr_restart123456789");

  // Simulate 10 hours passing overnight while Nora is closed (exceeding the 5-minute maxDurationMs if human wait were counted).
  const tenHoursAgo = new Date(Date.now() - 10 * 3_600_000).toISOString();
  const restartedRuns = new Map(first.runs);
  const aged = structuredClone(persisted);
  aged.startedAt = tenHoursAgo;
  aged.pendingApproval = { ...aged.pendingApproval!, requestedAt: tenHoursAgo };
  restartedRuns.set(started.id, aged);

  // Simulate reopening Nora with a fresh runner backed by the persisted run store.
  const { createLoopRunner } = await import("@main/loops/loopRunner");
  const restartedRunner = createLoopRunner({
    store: {
      listDefinitions: async () => [workflowDef],
      saveDefinition: async () => {},
      deleteDefinition: async () => {},
      listRuns: async () => [...restartedRuns.values()],
      getRun: async (_project, runId) => restartedRuns.get(runId) ?? null,
      saveRun: async (run) => { restartedRuns.set(run.id, structuredClone(run)); },
      deleteRun: async (_project, runId) => { restartedRuns.delete(runId); }
    },
    nowIso: () => new Date().toISOString(),
    randomId: () => `restarted-${Math.random().toString(36).slice(2)}`,
    prepareWorktree: async () => { throw new Error("Should not re-prepare worktree on re-attach"); },
    runtime: {
      prepare: async (run) => {
        prepareCallsAfterRestart += 1;
        return run.roles.map((role) => role.kind === "approval" ? role : ({ ...role, conversationId: role.conversationId ?? `thread:${run.id}:${role.roleId}` }));
      },
      execute: async ({ prompt, conversationId }) => {
        publishTurns += 1;
        const result = workflowResult(prompt, "complete", "Published!");
        const current = restartedRuns.get(started.id);
        assert.ok(current?.activeRoleId);
        await restartedRunner.reportStage({
          ...result.report,
          projectId: current.projectId,
          runId: current.id,
          roleId: current.activeRoleId,
          conversationId
        });
        return { status: "completed", output: result.output, failure: null };
      }
    },
    orgApprovals: {
      async requestApproval() {
        requestCalls += 1;
        throw new Error("Should reuse existing pendingApproval instead of creating a duplicate");
      },
      async waitForApproval(_server, _orgId, approvalId) {
        settleAfterRestart = true;
        assert.equal(approvalId, "apr_restart123456789");
        return {
          id: approvalId,
          title: "Delivery: Sign-off",
          message: "Confirm release.",
          requestedBy: "user_alice",
          approver: { kind: "role", role: "admin" },
          source: { kind: "workflow", workflowName: "Delivery", runId: started.id, stageId: "sign-off" },
          attachments: [],
          status: "approved",
          createdAt: tenHoursAgo,
          expiresAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
          response: { decision: "approved", comment: "Ship it", respondedBy: "user_bob", respondedAt: new Date().toISOString() }
        };
      },
      async cancelApproval() {}
    },
    notifyRunChanged: () => {},
    notifyRunDeleted: () => {},
    notifyRunOutput: () => {},
    notifyDefinitionChanged: () => {},
    resolveWorkspaceStatePath: async (_project, rel) => rel
  });
  t.after(() => restartedRunner.dispose());

  // Listing runs at startup triggers recovery → re-attaches without pausing or duplicating the approval.
  await restartedRunner.listRuns("project");
  await until(() => restartedRuns.get(started.id)?.status === "completed");
  assert.equal(requestCalls, 1);
  assert.equal(settleAfterRestart, true);
  assert.equal(prepareCallsAfterRestart, 1);
  assert.equal(publishTurns, 1);
  assert.equal(restartedRuns.get(started.id)?.pendingApproval, null);
  assert.ok((restartedRuns.get(started.id)?.approvalWaitMs ?? 0) >= 9 * 3_600_000);
});
