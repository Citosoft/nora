import assert from "node:assert/strict";
import test from "node:test";
import { createAgentSignIn } from "@shared/remote-access/client/agentSignIn";
import type { AgentAccountsRequest, AgentAccountsResponse, SignInState } from "@shared/types/remote-access/agentAccounts.types";

const signInId = "00000000-0000-4000-8000-000000000001";
const method = (id: string) => ({ id, label: id, description: "" });
const waiting: SignInState = { status: "waiting", prompt: { url: "https://auth.example.com/", userCode: null, acceptsCode: true } };

function fixture({ methods = [method("browser")], canSignIn = true, refuseCode = false }: { methods?: ReturnType<typeof method>[]; canSignIn?: boolean; refuseCode?: boolean } = {}) {
  const sent: AgentAccountsRequest[] = [];
  let state: SignInState = waiting;
  let signedIn = 0;
  const signIn = createAgentSignIn({ agent: { kind: "claude", instanceId: "local" }, describeError: (cause, fallback) => cause instanceof Error ? cause.message : fallback,
    wait: () => new Promise((resolve) => setImmediate(resolve)), onSignedIn: () => { signedIn += 1; },
    async send(request): Promise<AgentAccountsResponse> {
      sent.push(request);
      if (request.kind === "read") return { kind: "account", account: { state: "signed-out" }, loginMethods: methods, canSignIn };
      if (request.kind === "code") { if (refuseCode) throw new Error("Offline."); state = { status: "done" }; }
      return { kind: "sign-in", signInId, state };
    } });
  const reached = (status: string): Promise<void> => new Promise((resolve) => {
    const check = (): void => { if (signIn.getSnapshot().view.status === status) { stop(); resolve(); } };
    const stop = signIn.subscribe(check);
    check();
  });
  return { signIn, sent, reached, signedIn: () => signedIn };
}

test("the only way to sign in is used at once, and a code finishes it", async () => {
  const f = fixture();
  const done = f.signIn.start();
  await f.reached("waiting");
  await f.signIn.submitCode("abc");
  await done;
  assert.equal(f.signIn.getSnapshot().view.status, "done");
  assert.equal(f.signedIn(), 1);
});

test("several ways to sign in are offered first", async () => {
  const f = fixture({ methods: [method("subscription"), method("console")] });
  await f.signIn.start();
  assert.equal(f.signIn.getSnapshot().view.status, "choosing");
  void f.signIn.choose("console");
  await f.reached("waiting");
  const started = f.sent.find((request) => request.kind === "start");
  assert.equal(started?.kind === "start" && started.methodId, "console");
  f.signIn.stop();
});

test("a code that does not arrive can be sent again, and stopping abandons the sign-in there", async () => {
  const f = fixture({ refuseCode: true });
  const ended = f.signIn.start();
  await f.reached("waiting");
  await f.signIn.submitCode("abc");
  assert.equal(f.signIn.getSnapshot().codeError, "Offline.");
  assert.equal(f.signIn.getSnapshot().view.status, "waiting");
  f.signIn.stop();
  await ended;
  assert.equal(f.sent.at(-1)?.kind, "cancel");
  assert.equal(f.signedIn(), 0);
});

test("an agent that can only be signed in there says so", async () => {
  const f = fixture({ canSignIn: false });
  await f.signIn.start();
  const { view } = f.signIn.getSnapshot();
  assert.match(view.status === "failed" ? view.message : "", /only be signed in on that computer/);
});
