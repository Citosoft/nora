import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHomeTriage } from "@main/focus/triage";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import type { MailCandidate, TriageDeps } from "@main/types/focus/home.types";
import type { TextGenerationRequest } from "@main/types/ai/textGeneration.types";

const hour = 3600000;
const task = { index: 0, title: "Choose a replacement venue", summary: "The venue is unavailable for Friday's event." };
function candidate(key: string): MailCandidate {
  return { key, account: "Work", title: "Friday", sender: "pat@example.org", receivedAt: "2026-12-10T12:00:00Z",
    url: "https://mail.google.com/mail/u/0/#inbox/aa", read: async () => ({ excerpt: "Private note. The room is double booked.", previewOnly: false }) };
}

async function fixture(t: test.TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "nora-triage-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const ai = { ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: "claude" as const, homeTriageEnabled: true };
  const requests: TextGenerationRequest[] = [];
  const clock = { now: Date.parse("2026-12-14T12:00:00Z") };
  const deps: TriageDeps = {
    settings: () => ai, now: () => clock.now, file: join(dir, "ledger.json"),
    codec: { encrypt: (value) => value, decrypt: (value) => value },
    sources: {
      cloud: async () => assert.fail("unexpected cloud fallback"), local: async () => assert.fail("unexpected local fallback"),
      async runtime(provider, request) {
        assert.equal(provider, "claude");
        requests.push(request);
        return { text: JSON.stringify({ actions: [task] }), usage: null, model: "test" };
      }
    }
  };
  return { ai, requests, deps, clock, triage: createHomeTriage(deps) };
}

test("one model decision covers a batch, including ignored mail, and survives restart without storing bodies", async (t) => {
  const { triage, requests, deps, clock } = await fixture(t);
  const messages = [candidate("a"), candidate("b")];
  const result = await triage.evaluate(messages);
  assert.equal(result.actions.length, 1);
  assert.equal(result.actions[0].title, task.title);
  assert.equal(result.actions[0].kind, "mail");
  assert.equal(result.actions[0].url, messages[0].url);
  assert.match(requests[0].user, /double booked/);
  assert.doesNotMatch(requests[0].user, /mail.google.com/);
  assert.doesNotMatch(await readFile(deps.file, "utf8"), /Private note|pat@example/);
  clock.now += 2 * hour;
  const loaded = createHomeTriage(deps);
  for (const message of messages) message.read = async () => assert.fail("unexpected reread");
  assert.deepEqual(await loaded.evaluate(messages), result);
  assert.deepEqual((await loaded.evaluate([messages[1]])).actions, []);
  assert.equal(requests.length, 1);
});

test("limits the whole profile to eight messages per batch and four attempts in a rolling day", async (t) => {
  const { triage, requests, clock, deps } = await fixture(t);
  await triage.evaluate(Array.from({ length: 12 }, (_, i) => candidate(String(i))));
  assert.equal((requests[0].user.match(/double booked/g) ?? []).length, 8);
  assert.equal((await triage.evaluate([candidate("new")])).status, "limited");
  for (let i = 1; i <= 3; i++) {
    clock.now += hour;
    await triage.evaluate([candidate("batch" + i)]);
  }
  clock.now += 20 * hour;
  assert.equal((await createHomeTriage(deps).evaluate([candidate("next")])).status, "limited");
  assert.equal(requests.length, 4);
  clock.now += hour;
  assert.equal((await triage.evaluate([candidate("next")])).status, "ready");
  assert.equal(requests.length, 5);
});

test("untrusted provider output cannot supply links or nonexistent message references, and failures consume budget", async (t) => {
  const { deps, triage } = await fixture(t);
  assert.ok(deps.sources);
  deps.sources.runtime = async () => ({ text: JSON.stringify({ actions: [{ ...task, index: 99, url: "https://example.org" }] }), usage: null, model: null });
  assert.deepEqual(await triage.evaluate([candidate("a")]), { status: "model-unavailable", actions: [] });
  assert.equal((await triage.evaluate([candidate("a")])).status, "limited");
});

test("disabling during analysis aborts the call and drops late results", async (t) => {
  const { ai, deps, triage } = await fixture(t);
  assert.ok(deps.sources);
  let aborted = false;
  deps.sources.runtime = async (_, request) => {
    ai.homeTriageEnabled = false;
    triage.settingsChanged();
    aborted = request.signal?.aborted === true;
    return { text: JSON.stringify({ actions: [task] }), usage: null, model: null };
  };
  assert.deepEqual(await triage.evaluate([candidate("a")]), { status: "disabled", actions: [] });
  assert.ok(aborted);
});

test("one mixed review preserves model ordering, balances sources and keeps navigation references out of the prompt", async (t) => {
  const { deps, triage } = await fixture(t);
  assert.ok(deps.sources);
  const sent: string[] = [];
  deps.sources.runtime = async (_, request) => {
    sent.push(request.user);
    return { text: JSON.stringify({ actions: [{ ...task, index: 2 }, { ...task, title: "Answer the sender", index: 0 }] }), usage: null, model: null };
  };
  const at = "2026-12-10T12:00:00Z";
  const messages = [...Array.from({ length: 10 }, (_, i) => candidate("mail" + i)),
    { key: "task", item: { kind: "task" as const, ref: "private-path", source: "Work", title: "Book a room", detail: "Due Friday", at } },
    { key: "event", item: { kind: "event" as const, ref: "private-meeting-id", source: "Calendar", title: "Team lunch", detail: "Afternoon", at } }];
  const result = await triage.evaluate(messages);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Book a room/);
  assert.match(sent[0], /Team lunch/);
  assert.doesNotMatch(sent[0], /private-/);
  assert.equal((sent[0].match(/double booked/g) ?? []).length, 6);
  assert.deepEqual(result.actions.map((action) => action.kind), ["home", "mail"]);
  assert.equal(result.actions[0].kind, "home");
  assert.equal(result.actions[0].ref, "private-meeting-id");
  assert.deepEqual((await triage.evaluate(messages)).actions, result.actions);
  assert.equal(sent.length, 1);
});

test("custom review size, interval and rolling cap apply to the existing ledger across restarts", async (t) => {
  const { ai, deps, triage, requests, clock } = await fixture(t);
  ai.homeTriageLimits = { batchSize: 2, dailyReviews: 5, intervalMinutes: 30 };
  const start = clock.now;
  await triage.evaluate([candidate("a"), candidate("b"), candidate("c")]);
  assert.equal((requests[0].user.match(/double booked/g) ?? []).length, 2);
  const waiting = await triage.evaluate([candidate("c")]);
  assert.deepEqual(waiting, { status: "limited", reason: "interval", nextReviewAt: start + hour / 2, actions: [] });
  clock.now += hour / 2;
  await triage.evaluate([candidate("c")]);
  clock.now += hour / 2;
  await triage.evaluate([candidate("d")]);
  ai.homeTriageLimits = { ...ai.homeTriageLimits, dailyReviews: 2 };
  const resumed = createHomeTriage(deps);
  const capped = await resumed.evaluate([candidate("a"), candidate("e")]);
  assert.equal(capped.status, "limited");
  assert.equal(capped.reason, "daily");
  assert.equal(capped.nextReviewAt, start + 24.5 * hour);
  assert.equal(capped.actions.length, 1);
  assert.equal(requests.length, 3);
  clock.now = capped.nextReviewAt;
  assert.equal((await resumed.evaluate([candidate("e")])).status, "ready");
  assert.equal(requests.length, 4);
});

test("a busy inbox shares one review with another account", async (t) => {
  const { ai, requests, triage } = await fixture(t);
  ai.homeTriageLimits = { ...ai.homeTriageLimits, batchSize: 2 };
  await triage.evaluate([candidate("a"), candidate("b"), { ...candidate("c"), account: "Personal", title: "Insurance renewal" }]);
  assert.equal(requests.length, 1);
  assert.match(requests[0].user, /Insurance renewal/);
});

test("maps related workspaces by index without leaking ids, persists across restarts, and ignores invalid or removed workspaces", async (t) => {
  const { deps, requests, triage } = await fixture(t);
  assert.ok(deps.sources);
  const workspaces = [
    { id: "ws-secret-1", name: "nora-oss", kind: "repository" as const },
    { id: "ws-secret-2", name: "Personal", kind: "personal" as const }
  ];
  deps.sources.runtime = async (_, request) => {
    requests.push(request);
    return {
      text: JSON.stringify({
        actions: [
          { index: 0, title: "Fix login bug", summary: "Customer reported a sign-in issue.", workspaceIndex: 0 },
          { index: 1, title: "Check invoice", summary: "Confirm billing details.", workspaceIndex: 99 }
        ]
      }),
      usage: null,
      model: "test"
    };
  };
  const messages = [candidate("a"), candidate("b")];
  const result = await triage.evaluate(messages, workspaces);
  assert.match(requests[0].user, /"name":"nora-oss"/);
  assert.doesNotMatch(requests[0].user, /ws-secret-/);
  assert.equal(result.actions.length, 2);
  assert.equal(result.actions[0].workspaceId, "ws-secret-1");
  assert.equal(result.actions[1].workspaceId, undefined);

  const reloaded = createHomeTriage(deps);
  const cached = await reloaded.evaluate(messages, workspaces);
  assert.equal(cached.actions[0].workspaceId, "ws-secret-1");

  const afterRemoval = await reloaded.evaluate(messages, [workspaces[1]]);
  assert.equal(afterRemoval.actions[0].workspaceId, undefined);
});

test("supports persistent done, snooze, mute feedback loop, daily brief, and buckets", async (t) => {
  const { deps, requests, clock, triage } = await fixture(t);
  assert.ok(deps.sources);
  deps.sources.runtime = async (_, request) => {
    requests.push(request);
    return {
      text: JSON.stringify({
        brief: "Two priorities need your input this afternoon.",
        actions: [
          { index: 0, bucket: "top", title: "Approve launch", summary: "Blocking today's deploy." },
          { index: 1, bucket: "waiting", title: "Waiting on Alice", summary: "No reply for 2 days." }
        ]
      }),
      usage: null,
      model: "test"
    };
  };
  const messages = [candidate("a"), candidate("b")];
  const initial = await triage.evaluate(messages);
  assert.equal(initial.brief, "Two priorities need your input this afternoon.");
  assert.deepEqual(initial.actions.map((a) => a.bucket), ["top", "waiting"]);
  assert.equal(initial.actions[0].key, "a");

  await triage.command({ kind: "snooze", key: "a", until: clock.now + 2 * hour });
  const whileSnoozed = await triage.evaluate(messages);
  assert.deepEqual(whileSnoozed.actions.map((a) => a.key), ["b"]);
  assert.equal(whileSnoozed.hiddenCount, 1);

  clock.now += 3 * hour;
  const afterSnooze = await triage.evaluate(messages);
  assert.deepEqual(afterSnooze.actions.map((a) => a.key), ["a", "b"]);

  await triage.command({ kind: "mute", key: "b", pattern: "Newsletter updates" });
  const afterMute = await triage.evaluate(messages);
  assert.deepEqual(afterMute.actions.map((a) => a.key), ["a"]);
  assert.equal(afterMute.mutedCount, 1);

  await triage.evaluate([...messages, candidate("c")]);
  assert.match(requests[1].user, /"ignoredPreferences":\["Newsletter updates"\]/);

  await triage.command({ kind: "restore-hidden" });
  const restored = await triage.evaluate(messages);
  assert.deepEqual(restored.actions.map((a) => a.key), ["a", "b"]);

  await triage.command({ kind: "clear-mutes" });
  const cleared = await triage.evaluate(messages);
  assert.equal(cleared.mutedCount, undefined);
});
