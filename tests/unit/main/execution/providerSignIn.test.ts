import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { CodexAdapter } from "@main/providers/codex/adapter";
import { createLoginAttempts } from "@main/execution/loginAttempts";
import { createClaudeSignIn } from "@main/providers/claude/signIn";
import type { SignInPrompt } from "@shared/types/remote-access/agentAccounts.types";
import { noAttachments } from "../../helpers/attachments";

const server = join(process.cwd(), "tests/unit/main/execution/fixtures/codexServer.cjs");
const never = new Promise<string>(() => {});
async function folder(t: TestContext): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "nora-sign-in-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}
function codex(t: TestContext, mode: string, environment: Record<string, string> = {}): CodexAdapter {
  const adapter = new CodexAdapter({ attachments: noAttachments, instanceId: "local", executable: process.execPath, arguments: [server],
    environment: { NORA_CODEX_FIXTURE_MODE: mode, ...environment }, policies: {}, now: () => "2026-12-24T10:00:00.000Z", idleCloseMs: 20 });
  t.after(() => adapter.close());
  return adapter;
}

test("Codex signs in with a code for the page and knows at once that it did", async (t) => {
  const adapter = codex(t, "signed-out");
  const before = await adapter.account({ kind: "read" });
  assert.ok(before.kind === "account" && before.account.state === "signed-out");
  const prompts: SignInPrompt[] = [];
  await adapter.signIn({ signal: new AbortController().signal, code: never, onPrompt: (prompt) => prompts.push(prompt) });
  assert.deepEqual(prompts, [{ url: "https://auth.example.com/device", userCode: "ABCD-1234", acceptsCode: false }]);
  const after = await adapter.account({ kind: "read" });
  assert.ok(after.kind === "account" && after.account.state === "signed-in");
});

test("Codex says why a sign-in could not start or was refused, without its own details", async (t) => {
  const options = { signal: new AbortController().signal, code: never, onPrompt() {} };
  await assert.rejects(codex(t, "no-device-code").signIn(options), (error: Error) => /device code sign-in is turned on/.test(error.message) && !/secret/.test(error.message));
  await assert.rejects(codex(t, "approval").signIn(options), /refused or ran out of time/);
});

test("Codex stays open while someone is signing in and is told when they give up", async (t) => {
  const file = join(await folder(t), "cancelled");
  const adapter = codex(t, "sign-in-pending", { NORA_CODEX_CANCEL_FILE: file });
  const controller = new AbortController();
  let settled = false;
  const signIn = adapter.signIn({ signal: controller.signal, code: never, onPrompt() {} }).catch((error: Error) => error).finally(() => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(settled, false, "the idle limit must not end it");
  controller.abort();
  assert.ok(await signIn instanceof Error);
  // The file exists for a moment before its text is written.
  for (let tries = 0; tries < 100 && !await readFile(file, "utf8").catch(() => ""); tries += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(await readFile(file, "utf8"), "login");
});

test("Claude signs in with the code its page shows", { skip: process.platform === "win32" }, async (t) => {
  const executablePath = join(await folder(t), "claude");
  await writeFile(executablePath, `#!/bin/sh
[ "$1 $2 $3" = "auth login --console" ] || exit 9
printf 'Opening browser to sign in…\\nIf the browser did not open, visit:\\nhttps://claude.example.com/oauth?state=a'
sleep 0.1
printf 'b-c\\nPaste code here if prompted > '
read code
[ "$code" = "good#code" ] || { echo "Couldn't log in" >&2; exit 1; }
`);
  await chmod(executablePath, 0o755);
  const signIn = createClaudeSignIn({ executablePath, environment: {} } as Parameters<typeof createClaudeSignIn>[0]);
  const attempt = async (value: string): Promise<SignInPrompt[]> => {
    const prompts: SignInPrompt[] = [];
    let submit: (code: string) => void = () => {};
    const code = new Promise<string>((resolve) => { submit = resolve; });
    await signIn({ methodId: "console", signal: new AbortController().signal, code, onPrompt(prompt) { prompts.push(prompt); submit(value); } });
    return prompts;
  };
  assert.deepEqual(await attempt("good#code"), [{ url: "https://claude.example.com/oauth?state=ab-c", userCode: null, acceptsCode: true }]);
  await assert.rejects(attempt("wrong"), /did not accept the sign-in/);
  const controller = new AbortController();
  await assert.rejects(signIn({ methodId: "console", signal: controller.signal, code: never, onPrompt: () => controller.abort() }), /cancelled/);
  await assert.rejects(signIn({ methodId: "unheard-of", signal: controller.signal, code: never, onPrompt() {} }), /isn't supported/);
});

async function loginState(read: () => ReturnType<CodexAdapter["account"]>): Promise<string | undefined> {
  for (let tries = 0; tries < 200; tries += 1) {
    const result = await read();
    if (result.kind === "account" && result.login !== "pending") return result.login;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return "pending";
}

test("Codex reports how a browser sign-in ended even when the account stays the same", async (t) => {
  for (const [mode, ended] of [["approval", "completed"], ["sign-in-refused", "failed"]]) {
    const adapter = codex(t, mode);
    const before = await adapter.account({ kind: "read" });
    assert.equal(before.kind === "account" && before.login, undefined);
    assert.equal((await adapter.account({ kind: "login" })).kind, "login");
    assert.equal(await loginState(() => adapter.account({ kind: "read" })), ended);
  }
});

test("only the latest sign-in attempt counts", async () => {
  const logins = createLoginAttempts();
  assert.equal(logins.state(), undefined);
  let finishFirst: (success: boolean) => void = () => {};
  logins.begin(new Promise((resolve) => { finishFirst = resolve; }));
  logins.begin(new Promise(() => {}));
  finishFirst(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(logins.state(), "pending");
  logins.begin(Promise.reject(new Error("gone")));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(logins.state(), "failed");
});
