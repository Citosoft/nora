import assert from "node:assert/strict";
import test from "node:test";
import { createConnectorAuthPrompts, requestConnectorConfirmation } from "@main/connectors/authPrompts";
import type { ConnectorAuthPrompt } from "@shared/types/connectors/authPrompt.types";

test("ask opens a prompt, joins concurrent waiters for the same connector, and settles them together", async () => {
  const changes: ConnectorAuthPrompt[][] = [];
  let sequence = 0;
  const prompts = createConnectorAuthPrompts({
    nextId: () => `p${++sequence}`,
    now: () => "2026-11-25T12:00:00.000Z",
    timeoutMs: 60_000,
    onChanged: (pending) => { changes.push([...pending]); }
  });
  const draft = {
    conversationIds: ["worker", "chat"] as const,
    connectorId: "00000000-0000-4000-8000-000000000001",
    connectorName: "Linear",
    serverName: "linear",
    message: "Authorize Linear"
  };
  const first = prompts.ask({ ...draft }, new AbortController().signal);
  const second = prompts.ask({ ...draft }, new AbortController().signal);
  assert.equal(prompts.pending().length, 1);
  assert.deepEqual(prompts.pending()[0]?.conversationIds, ["worker", "chat"]);
  prompts.signedIn(draft.connectorId);
  assert.deepEqual(await first, { kind: "signed-in" });
  assert.deepEqual(await second, { kind: "signed-in" });
  assert.deepEqual(prompts.pending(), []);
  assert.ok(changes.some((pending) => pending.length === 1));
  assert.deepEqual(changes.at(-1), []);
});

test("decline and unanswered settle the waiting call without signing in", async () => {
  const prompts = createConnectorAuthPrompts({
    nextId: () => "p1",
    now: () => "2026-11-25T12:00:00.000Z",
    timeoutMs: 20,
    onChanged: () => {}
  });
  const draft = {
    conversationIds: ["c1"] as const,
    connectorId: "00000000-0000-4000-8000-000000000002",
    connectorName: "GitHub",
    serverName: "github"
  };
  const waiting = prompts.ask({ ...draft }, new AbortController().signal);
  const prompt = prompts.pending()[0];
  assert.ok(prompt);
  prompts.settle(prompt.id, { kind: "declined" });
  assert.deepEqual(await waiting, { kind: "declined" });

  const timedOut = await prompts.ask({ ...draft }, new AbortController().signal);
  assert.deepEqual(timedOut, { kind: "unanswered" });
});

const calendar = { id: "00000000-0000-4000-8000-000000000002", name: "Google Calendar", serverName: "google_calendar", url: "https://calendarmcp.googleapis.com/mcp/v1" };
const confirmForm = { mode: "form" as const, message: "Delete \"Team standup\"?", requestedSchema: { type: "object", properties: {} } };
const brokerFor = (timeoutMs = 60_000) => createConnectorAuthPrompts({ nextId: (() => { let n = 0; return () => `c${++n}`; })(),
  now: () => "2026-12-30T12:00:00.000Z", timeoutMs, onChanged: () => {} });

test("each confirmation gets its own prompt with an expiry, and signing in never settles one", async () => {
  const prompts = brokerFor();
  const first = requestConnectorConfirmation(prompts, calendar, ["thread", "chat"], confirmForm, new AbortController().signal);
  const second = requestConnectorConfirmation(prompts, calendar, ["thread"], confirmForm, new AbortController().signal);
  assert.equal(prompts.pending().length, 2);
  const [one, two] = prompts.pending();
  assert.ok(one?.confirmation && two);
  assert.equal(one.confirmation.expiresAt, "2026-12-30T12:01:00.000Z");
  assert.equal(one.confirmation.request.kind, "approval");
  assert.deepEqual(one.logo, { kind: "domain", domain: "calendar.google.com" });
  prompts.signedIn(calendar.id);
  prompts.settle(one.id, { kind: "send-email" });
  assert.equal(prompts.pending().length, 2);
  prompts.settle(one.id, { kind: "confirmed", response: { kind: "approval", optionId: "accept" } });
  prompts.settle(two.id, { kind: "cancelled" });
  assert.deepEqual(await first, { kind: "answered", result: { action: "accept", content: {} } });
  assert.deepEqual(await second, { kind: "answered", result: { action: "cancel" } });
});

test("a sign-in prompt cannot be confirmed, and an open confirmation never joins a sign-in", async () => {
  const prompts = brokerFor();
  const signIn = prompts.ask({ conversationIds: ["thread"], connectorId: calendar.id, connectorName: calendar.name, serverName: calendar.serverName }, new AbortController().signal);
  const confirmation = requestConnectorConfirmation(prompts, calendar, ["thread"], confirmForm, new AbortController().signal);
  assert.equal(prompts.pending().length, 2);
  const [signInPrompt, confirmationPrompt] = prompts.pending();
  assert.ok(signInPrompt && confirmationPrompt);
  prompts.settle(signInPrompt.id, { kind: "confirmed", response: { kind: "approval", optionId: "accept" } });
  prompts.settle(signInPrompt.id, { kind: "cancelled" });
  assert.equal(prompts.pending().length, 2);
  prompts.signedIn(calendar.id);
  assert.deepEqual(await signIn, { kind: "signed-in" });
  prompts.settle(confirmationPrompt.id, { kind: "declined" });
  assert.deepEqual(await confirmation, { kind: "answered", result: { action: "decline" } });
});

test("a confirmation lapses unanswered, and is unavailable without a thread or a broker", async () => {
  const prompts = brokerFor(20);
  assert.deepEqual(await requestConnectorConfirmation(prompts, calendar, ["thread"], confirmForm, new AbortController().signal), { kind: "unanswered" });
  assert.deepEqual(prompts.pending(), []);
  assert.deepEqual(await requestConnectorConfirmation(prompts, calendar, [], confirmForm, new AbortController().signal), { kind: "unavailable" });
  assert.deepEqual(await requestConnectorConfirmation(undefined, calendar, ["thread"], confirmForm, new AbortController().signal), { kind: "unavailable" });
  const aborted = new AbortController();
  aborted.abort();
  assert.deepEqual(await requestConnectorConfirmation(prompts, calendar, ["thread"], confirmForm, aborted.signal), { kind: "unanswered" });
});

test("a link-mode request becomes an approval showing the link, and an unsafe link is declined without asking", async () => {
  const prompts = brokerFor();
  const linked = requestConnectorConfirmation(prompts, calendar, ["thread"], { mode: "url", message: "Finish in your browser", url: "https://accounts.google.com/x" }, new AbortController().signal);
  const [prompt] = prompts.pending();
  assert.ok(prompt?.confirmation?.request.kind === "approval");
  assert.equal(prompt.confirmation.request.details?.url, "https://accounts.google.com/x");
  prompts.settle(prompt.id, { kind: "confirmed", response: { kind: "approval", optionId: "accept" } });
  assert.deepEqual(await linked, { kind: "answered", result: { action: "accept" } });
  assert.deepEqual(await requestConnectorConfirmation(prompts, calendar, ["thread"], { mode: "url", url: "javascript:alert(1)" }, new AbortController().signal),
    { kind: "answered", result: { action: "decline" } });
  assert.deepEqual(prompts.pending(), []);
});
