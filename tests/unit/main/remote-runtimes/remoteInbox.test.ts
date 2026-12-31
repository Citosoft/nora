import assert from "node:assert/strict";
import test from "node:test";
import { createComputerInboxFeed } from "@main/inbox/computers";
import { startComputersNotifier } from "@main/inbox/notifier";
import { inboxFromHost } from "@main/remote-runtimes/environment";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import { connectedDesktop, remoteComputer, until } from "./remoteFixture";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";
type Computer = Awaited<ReturnType<typeof remoteComputer>>;

/** Leaves a thread on the computer waiting for an approval. */
function askApproval({ execution }: Computer, title: string): void {
  execution.setTime(new Date().toISOString());
  execution.create(); execution.submit(); execution.engine.claimEffect();
  execution.update({ kind: "started", eventId: "start", nativeConversationId: "native", nativeTurnId: "turn" });
  const run = execution.snapshot().runs[0];
  execution.engine.accept({ kind: "request", eventId: "approval", conversationId: "conversation", runId: run.id, attemptId: run.attemptId,
    request: { kind: "approval", id: "approval", nativeId: "native-approval", runId: run.id, attemptId: run.attemptId, status: "pending", title,
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 600_000).toISOString(), options: [{ id: "allow", label: "Allow once" }] } });
}

test("what another computer needs arrives by itself, is answered there and stays known while it is offline", { timeout: 20_000 }, async (t) => {
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  const desktop = connectedDesktop(t, [studio, server]);
  const items = (runtimeId: string) => desktop.service.inboxes().find((inbox) => inbox.runtimeId === runtimeId)?.items ?? null;
  const online = () => desktop.service.view().runtimes.find((runtime) => runtime.runtimeId === STUDIO)?.connection.status === "online";
  const notices: string[] = []; const badges: number[] = [];
  let allowed = true;
  t.after(startComputersNotifier({ computers: createComputerInboxFeed(desktop.service), now: () => new Date().toISOString(), shouldNotify: () => allowed,
    notify: (notice, runtimeId) => notices.push(`${runtimeId}: ${notice.title}`), setBadge: (count) => badges.push(count) }));
  askApproval(server, "Already waiting?");
  desktop.service.start();
  await until(() => items(STUDIO)?.length === 0 && items(SERVER)?.length === 1 && badges.at(-1) === 1, "both inboxes");
  assert.deepEqual(notices, [], "what was already waiting is counted, not announced");

  await until(online, "the live connection");
  askApproval(studio, "Run npm test?");
  await until(() => items(STUDIO)?.length === 1, "the new approval");
  const [item] = items(STUDIO) ?? [];
  assert.ok(item?.kind === "request");
  assert.equal(item.conversation.workspace.environmentId, STUDIO);
  assert.equal(badges.at(-1), 2);
  assert.equal(notices.length, 1);
  assert.match(notices[0], /^studio-computer-01: .* on Studio$/);

  await desktop.service.updateInbox(STUDIO, { kind: "snooze", itemIds: [item.id], until: new Date(Date.now() + 3_600_000).toISOString() });
  assert.ok(items(STUDIO)?.[0].snoozedUntil, "a change shows as soon as it is made");
  assert.ok(studio.inbox.snapshot().items[0].snoozedUntil);
  assert.equal(server.inbox.snapshot().items[0].snoozedUntil, null, "the same item ID on another computer is left alone");
  assert.equal(badges.at(-1), 1);
  allowed = false;
  await desktop.service.updateInbox(STUDIO, { kind: "unsnooze", itemIds: [item.id] });
  assert.equal(notices.length, 1, "nothing is announced while notifications are off");
  assert.equal(badges.at(-1), 2);

  await studio.stop();
  await until(() => !online(), "the computer to go offline");
  assert.equal(items(STUDIO)?.length, 1);
  assert.equal(badges.at(-1), 1, "an offline computer cannot be answered, so it is not counted");
  await assert.rejects(desktop.service.updateInbox(STUDIO, { kind: "unsnooze", itemIds: [item.id] }), /Studio is offline/);
  await assert.rejects(desktop.service.updateInbox("unknown-computer-1", { kind: "unsnooze", itemIds: [item.id] }), /no longer on your account/);

  studio.inbox.execute({ kind: "snooze", itemIds: [item.id], until: new Date(Date.now() + 3_600_000).toISOString() });
  await studio.restart();
  await until(() => online() && items(STUDIO)?.[0].snoozedUntil !== null, "changes made there while it was away");

  const response = desktop.service.endpoint(SERVER)?.execute({ kind: "respond", commandId: "answer", conversationId: "conversation", requestId: "approval", response: { kind: "approval", optionId: "allow" } });
  await response;
  await until(() => items(SERVER)?.length === 0 && badges.at(-1) === 0, "the answered approval to leave");
  desktop.setSession(null);
  assert.deepEqual(desktop.service.inboxes(), []);
});

test("a busy computer's inbox is read at a steady pace", { timeout: 20_000 }, async (t) => {
  const studio = await remoteComputer(t, STUDIO, "Studio");
  const desktop = connectedDesktop(t, [studio]);
  const reads = () => desktop.requests.filter((path) => path === RUNTIME_ROUTES.inbox).length;
  studio.execution.create();
  await desktop.service.refresh();
  await until(() => reads() === 1 && desktop.service.view().runtimes[0]?.connection.status === "online", "the first read");
  for (let index = 0; index < 20; index += 1) {
    studio.execution.command({ kind: "rename", commandId: `rename-${index}`, conversationId: "conversation", title: `Title ${index}` });
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(reads() >= 2 && reads() <= 3, `read ${reads()} times`);
});

test("the list is checked again in the background, sooner after a failure, without looking busy", { timeout: 20_000 }, async (t) => {
  const studio = await remoteComputer(t, STUDIO, "Studio");
  const desktop = connectedDesktop(t, [studio]);
  const relists = () => desktop.relists.filter((entry) => entry.delayMs > 60_000);
  desktop.setListed([]);
  desktop.service.start();
  await until(() => relists().length === 1, "the first list");
  desktop.setListed([studio.entry]);
  const before = desktop.views.length;
  relists()[0].work();
  await until(() => desktop.service.view().runtimes.length === 1, "the new computer");
  assert.ok(desktop.views.slice(before).every((view) => view.status === "ready"));
  desktop.holdLists(Promise.reject(new Error("No network")));
  await desktop.service.refresh();
  assert.equal(desktop.service.view().status, "error");
  assert.equal(relists().length, 0, "a failed list is tried again within a minute instead");
});

test("organisation items stay with this computer, which already lists them", () => {
  const base = { workspaceId: null, occurredAt: "2026-12-24T10:00:00.000Z", readAt: null, snoozedUntil: null };
  const connector = { ...base, kind: "connector" as const, id: "connector:linear", connectorId: "linear", name: "Linear" };
  assert.deepEqual(inboxFromHost(STUDIO, { items: [connector, { ...base, kind: "org-thread", id: "thread", server: "https://teams.example.com", orgId: "org", orgName: "Org",
    threadId: "shared", title: "Shared", authorName: null, preview: null, unreadCount: 1, hasUnreadMention: false, tier: "update" }] }), { items: [connector] });
});
