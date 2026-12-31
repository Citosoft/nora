import assert from "node:assert/strict";
import test from "node:test";
import { canRetryRun, retryCommands } from "@/components/app/logic/retryRun";
import { runProviderSignIn } from "@/components/app/logic/providerSignIn";
import { providerNeedingSignIn } from "@/components/app/logic/signInNeed";
import type { ProviderAccountView, SignInNeedInput } from "@/components/app/types/providerAccount.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ConversationRun } from "@shared/types/conversation/contracts.types";
import type { ProviderAccountResult, ProviderLoginState } from "@shared/types/provider/account.types";

const account = { state: "signed-in", method: "Claude Max", label: "me@example.test" } as const;
const before: ProviderAccountView = { status: "ready", account };
const read = (login?: ProviderLoginState): ProviderAccountResult => ({ kind: "account", account, loginMethods: [], ...(login ? { login } : {}) });

function signIn(reads: ProviderAccountResult[]) {
  let time = 0;
  return runProviderSignIn({ now: () => time, wait: async (delayMs) => { time += delayMs; }, openUrl: async () => {},
    call: async (action) => action.kind === "login" ? { kind: "login-started" } : reads.length > 1 ? reads.shift() ?? read() : reads[0] }, { before, isCurrent: () => true });
}

test("signing back in to the same account finishes when the runtime says so", async () => {
  assert.equal((await signIn([read("pending"), read("completed")])).finished, true);
});

test("a failed or unfinished sign-in never counts as signed in, though the old account is still reported", async () => {
  const failed = await signIn([read("pending"), read("failed")]);
  assert.deepEqual([failed.finished, failed.view.status], [false, "error"]);
  assert.equal((await signIn([read("pending")])).finished, false);
});

const failure = { code: "authentication", message: "Sign in", retryable: true } as const;
const run = { id: "old", conversationId: "chat", instruction: "Hello", state: "failed", failure, workspaceId: "app", chatText: "Hi" } as ConversationRun;

test("a chat names the provider of the work thread that is signed out", () => {
  const providers = [{ kind: "claude", instanceId: "local", label: "Claude" }, { kind: "codex", instanceId: "local", label: "Codex" }] as NativeProvider[];
  const workThreads = [{ providerKind: "claude", instanceId: "local", latestRun: null }, { providerKind: "codex", instanceId: "local", latestRun: run }] as SignInNeedInput["workThreads"];
  const need = (input: Partial<SignInNeedInput>) => providerNeedingSignIn({ failure, binding: null, workThreads, providers, ...input })?.kind;
  assert.equal(need({}), "codex");
  assert.equal(need({ binding: { kind: "claude", instanceId: "local" } }), "claude", "a thread's own provider comes first");
  assert.equal(need({ failure: { ...failure, code: "provider" } }), undefined);
  assert.equal(need({ providers: [] }), undefined);
});

test("retrying resends the message as it was, ahead of a paused queue", () => {
  let id = 0;
  const [submit, ...rest] = retryCommands(run, false, () => `n${++id}`);
  assert.deepEqual(submit, { kind: "submit", commandId: "n2", conversationId: "chat", runId: "n1", instruction: "Hello", workspaceId: "app", chatText: "Hi" });
  assert.equal(rest.length, 0);
  const queued = retryCommands(run, true, () => `n${++id}`);
  assert.deepEqual(queued.map((command) => command.kind), ["submit", "force-steer-queued"]);
  assert.equal(queued[1].kind === "force-steer-queued" && queued[0].kind === "submit" && queued[1].runId === queued[0].runId, true);
  assert.equal(canRetryRun(run), true);
  assert.equal(canRetryRun({ ...run, action: "compact" } as ConversationRun), false);
  assert.equal(canRetryRun({ ...run, state: "completed" }), false);
});
