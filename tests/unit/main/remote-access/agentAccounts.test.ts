import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { ProviderSignInError } from "@main/execution/signInError";
import { createAgentAccounts } from "@main/remote-access/agent-accounts/service";
import type { ProviderSignInOptions } from "@main/types/execution/signIn.types";
import { agentAccountsResponseSchema } from "@shared/remote-access/agentAccounts";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { AgentAccountsRequest, SignInState } from "@shared/types/remote-access/agentAccounts.types";
import { runtimeFixture } from "./runtimeFixture";

const codex = { providerKind: "codex", instanceId: "local" } as const;
const prompt = { url: "https://auth.example.com/device", userCode: null, acceptsCode: true };
const settle = () => new Promise(setImmediate);

function setup(t: TestContext, timeoutMs = 60_000) {
  const attempts: { options: ProviderSignInOptions; finish(): void; fail(error: Error): void }[] = [];
  const accounts = createAgentAccounts({ nextId: randomUUID, timeoutMs, host: { environmentId: "local", canSignIn: (kind) => kind !== "cursor",
    account: async () => ({ kind: "account", account: { state: "signed-out" }, loginMethods: [] }),
    signIn: (_kind, _instanceId, options) => new Promise((finish, fail) => { attempts.push({ options, finish, fail }); options.signal.addEventListener("abort", () => fail(new Error("aborted"))); }) } });
  t.after(() => accounts.close());
  const ask = async (request: AgentAccountsRequest): Promise<{ signInId: string; state: SignInState }> => {
    const response = await accounts.handle(request);
    assert.ok(response.kind === "sign-in");
    return response;
  };
  return { accounts, attempts, ask };
}

test("a sign-in goes from its page, through the code, to done", async (t) => {
  const { ask, attempts } = setup(t);
  const { signInId, state } = await ask({ kind: "start", ...codex });
  assert.equal(state.status, "starting");
  await assert.rejects(ask({ kind: "code", signInId, code: "early" }), /not waiting for a code/);
  attempts[0].options.onPrompt(prompt);
  assert.deepEqual((await ask({ kind: "status", signInId })).state, { status: "waiting", prompt });
  assert.equal((await ask({ kind: "code", signInId, code: "abc#def" })).state.status, "checking");
  assert.equal(await attempts[0].options.code, "abc#def");
  await assert.rejects(ask({ kind: "code", signInId, code: "twice" }), /not waiting for a code/);
  attempts[0].finish();
  await settle();
  assert.equal((await ask({ kind: "status", signInId })).state.status, "done");
});

test("only failures worded for people are passed on", async (t) => {
  const { ask, attempts } = setup(t);
  const outcome = async (error: Error) => { const { signInId } = await ask({ kind: "start", ...codex }); attempts.at(-1)?.fail(error); await settle(); return (await ask({ kind: "status", signInId })).state; };
  assert.deepEqual(await outcome(new ProviderSignInError("Codex refused.")), { status: "failed", message: "Codex refused." });
  assert.deepEqual(await outcome(new Error("secret details")), { status: "failed", message: "The agent could not be signed in. Try again." });
});

test("a new sign-in replaces the one under way, and one nobody finishes ends by itself", async (t) => {
  const { ask, attempts } = setup(t, 40);
  const first = await ask({ kind: "start", ...codex });
  const second = await ask({ kind: "start", ...codex });
  assert.equal(attempts[0].options.signal.aborted, true);
  assert.equal(attempts[1].options.signal.aborted, false);
  await new Promise((resolve) => setTimeout(resolve, 120));
  for (const { signInId } of [first, second]) assert.equal((await ask({ kind: "status", signInId })).state.status, "failed");
  await assert.rejects(ask({ kind: "start", providerKind: "cursor", instanceId: "local" }), /only be signed in on that computer/);
  await assert.rejects(ask({ kind: "status", signInId: randomUUID() }), /no longer known/);
});

test("starting a sign-in is noted, never its code, and other accounts are refused", async (t) => {
  const { accounts, attempts } = setup(t);
  const f = runtimeFixture(t);
  assert.equal((await f.request(RUNTIME_ROUTES.agentAccounts, { kind: "read", ...codex })).status, 503);
  f.options.agentAccounts = accounts;
  const started = agentAccountsResponseSchema.parse(await (await f.request(RUNTIME_ROUTES.agentAccounts, { kind: "start", ...codex })).json());
  assert.ok(started.kind === "sign-in");
  attempts[0].options.onPrompt(prompt);
  assert.equal((await f.request(RUNTIME_ROUTES.agentAccounts, { kind: "code", signInId: started.signInId, code: "private-code" })).status, 200);
  assert.deepEqual(f.audit.map(({ action, targetId, outcome }) => ({ action, targetId, outcome })), [{ action: "sign-in-agent", targetId: "codex", outcome: "accepted" }]);
  assert.ok(!JSON.stringify(f.audit).includes("private-code"));
  assert.equal((await f.request(RUNTIME_ROUTES.agentAccounts, { kind: "read", ...codex }, { Authorization: "Bearer other.token.signature" })).status, 403);
});
