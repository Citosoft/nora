import assert from "node:assert/strict";
import test from "node:test";
import { signInOnComputer } from "@/components/app/logic/remote-runtimes/signInOnComputer";
import type { AgentAccountsRequest, SignInState } from "@shared/types/remote-access/agentAccounts.types";

const signInId = "00000000-0000-4000-8000-000000000001";
const waiting: SignInState = { status: "waiting", prompt: { url: "https://auth.example.com/device", userCode: "ABCD", acceptsCode: false } };

function fixture(answers: (SignInState | Error)[]) {
  const sent: AgentAccountsRequest["kind"][] = []; const seen: SignInState["status"][] = [];
  const controller = new AbortController();
  const run = (onState: (state: SignInState) => void = () => {}) => signInOnComputer({ provider: { kind: "codex", instanceId: "local" }, signal: controller.signal, wait: async () => {}, onStarted() {},
    onState(state) { seen.push(state.status); onState(state); },
    async send(request) { sent.push(request.kind); const answer = answers.length > 1 ? answers.shift() : answers[0]; if (!answer || answer instanceof Error) throw answer; return { kind: "sign-in", signInId, state: answer }; } });
  return { run, sent, seen, controller };
}

test("a sign-in is followed to the end through a dropped connection", async () => {
  const f = fixture([{ status: "starting" }, waiting, new Error("offline"), { status: "done" }]);
  await f.run();
  assert.deepEqual(f.seen, ["starting", "waiting", "done"]);
});

test("a refused sign-in rejects with the reason", async () => {
  await assert.rejects(fixture([{ status: "starting" }, { status: "failed", message: "Codex refused." }]).run(), /Codex refused/);
});

test("closing the dialog abandons the sign-in on the computer once", async () => {
  const f = fixture([waiting]);
  await f.run(() => f.controller.abort());
  assert.deepEqual(f.sent, ["start", "cancel"]);
});
