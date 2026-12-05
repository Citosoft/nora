import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createSecretService } from "@main/secrets/service";
import { origin, secretsFixture } from "./fixture";
import type { SecretCommandInput, SecretCommandResult } from "@main/types/secrets/secrets.types";

// The wait timer is unref'd so it never keeps the app alive; with only that pending, Node 22's test
// runner sees the event loop drain mid-wait and cancels the test. Hold the loop open while the tests run.
const keepAlive = setInterval(() => undefined, 60_000);
after(() => clearInterval(keepAlive));

const live = new AbortController().signal;

test("long-running run_with_secrets hands off a job_id, streams redacted progress, and finishes via waitJob", async () => {
  const base = secretsFixture();
  base.store.save({ name: "API_TOKEN", purpose: "Deploys", projectId: "w", value: "s3cr3t-value" });

  const runner: {
    input: SecretCommandInput | null;
    finish: ((result: SecretCommandResult) => void) | null;
  } = { input: null, finish: null };
  const service = createSecretService({
    store: base.store,
    prompts: base.prompts,
    runCommand: (input) => new Promise<SecretCommandResult>((resolve) => {
      runner.input = input;
      runner.finish = resolve;
      input.onOutput?.("deploying with s3cr3t-value\n");
    })
  });

  const progressMessages: string[] = [];
  const pending = service.run({
    command: "deploy",
    secrets: ["API_TOKEN"],
    timeoutMs: 10_000,
    waitMs: 40,
    cwd: "/w",
    onProgress: (p) => progressMessages.push(p.message)
  }, origin(), live);

  const prompt = await base.nextPrompt();
  service.answer({ kind: "allow", promptId: prompt.id, remember: false });

  const first = await pending;
  assert.equal(first.kind, "running");
  if (first.kind !== "running") return;
  assert.match(first.output, /deploying with \[API_TOKEN redacted\]/);
  assert.doesNotMatch(first.output, /s3cr3t-value/);
  assert.ok(progressMessages.every((m) => !m.includes("s3cr3t-value")));

  const waiting = service.waitJob({ jobId: first.jobId, waitMs: 2_000 }, "thread", live);
  runner.input?.onOutput?.("done s3cr3t-value\n");
  runner.finish?.({ exitCode: 0, output: "deploying with s3cr3t-value\ndone s3cr3t-value\n", timedOut: false });

  const done = await waiting;
  assert.equal(done.kind, "ran");
  if (done.kind !== "ran") return;
  assert.equal(done.exitCode, 0);
  assert.match(done.output, /done \[API_TOKEN redacted\]/);
  assert.doesNotMatch(done.output, /s3cr3t-value/);
});

test("stopJob aborts a running secret command and scopes jobs to their conversation", async () => {
  const base = secretsFixture();
  base.store.save({ name: "API_TOKEN", purpose: "Deploys", projectId: "w", value: "top-secret" });

  let aborted = false;
  const service = createSecretService({
    store: base.store,
    prompts: base.prompts,
    runCommand: (input) => new Promise<SecretCommandResult>((resolve) => {
      input.onOutput?.("running top-secret\n");
      input.signal.addEventListener("abort", () => {
        aborted = true;
        resolve({ exitCode: null, output: "running top-secret\nstopped\n", timedOut: false });
      }, { once: true });
    })
  });

  const pending = service.run({ command: "long-task", secrets: ["API_TOKEN"], timeoutMs: 10_000, waitMs: 20, cwd: "/w" }, origin(), live);
  service.answer({ kind: "allow", promptId: (await base.nextPrompt()).id, remember: false });
  const running = await pending;
  assert.equal(running.kind, "running");
  if (running.kind !== "running") return;

  await assert.rejects(service.stopJob(running.jobId, "other-thread"), /No secret command job/);
  const stopped = await service.stopJob(running.jobId, "thread");
  assert.equal(aborted, true);
  assert.equal(stopped.exitCode, null);
  assert.match(stopped.output, /running \[API_TOKEN redacted\]/);
  assert.doesNotMatch(stopped.output, /top-secret/);
});
