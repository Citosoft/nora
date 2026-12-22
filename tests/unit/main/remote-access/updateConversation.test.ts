import assert from "node:assert/strict";
import test from "node:test";
import { executeRemoteCommand } from "@main/remote-access/http/commands";
import { matchRuntimeRoute } from "@main/remote-access/http/routes";
import { RuntimeFailure } from "@main/remote-access/http/failure";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import type { RemoteAuditEntry } from "@shared/types/remote-access/remoteAccess.types";
import { conversation } from "../nora-tools/fixture";

const AT = Date.parse("2026-12-21T10:00:00.000Z");
const identity = { userId: "user", sessionId: "session", expiresAt: AT + 60_000 };

function setup() {
  const thread = conversation("chat/1");
  const executed: ConversationCommand[] = [];
  const recorded: RemoteAuditEntry[] = [];
  const host = {
    environmentId: thread.workspace.environmentId,
    header: (id: string) => id === thread.id ? { conversation: thread } : null,
    execute: async (command: ConversationCommand) => {
      executed.push(command);
      return { commandId: command.commandId, conversationId: command.conversationId, cursor: 1, acceptedAt: new Date(AT).toISOString() };
    }
  };
  const options = { host, now: () => AT, permits: () => true, record: (entry: RemoteAuditEntry) => recorded.push(entry) } as unknown as RuntimeApiOptions;
  const update = (id: string, body: unknown) => executeRemoteCommand(options, matchRuntimeRoute("POST", RUNTIME_ROUTES.updateConversation(id)), body, identity);
  return { executed, recorded, update };
}

test("phones can rename, archive and restore a conversation", async () => {
  const { executed, recorded, update } = setup();
  await update("chat/1", { commandId: "one", change: { kind: "rename", title: "  Release notes " } });
  await update("chat/1", { commandId: "two", change: { kind: "archive" } });
  await update("chat/1", { commandId: "three", change: { kind: "unarchive" } });
  assert.deepEqual(executed, [
    { kind: "rename", title: "Release notes", commandId: "one", conversationId: "chat/1" },
    { kind: "archive", commandId: "two", conversationId: "chat/1" },
    { kind: "unarchive", commandId: "three", conversationId: "chat/1" }
  ]);
  assert.ok(recorded.every((entry) => entry.action === "update-conversation" && entry.outcome === "accepted"));
});

test("other changes and unknown conversations are refused", async () => {
  const { executed, update } = setup();
  await assert.rejects(update("chat/1", { commandId: "one", change: { kind: "set-access", access: "write" } }));
  await assert.rejects(update("chat/1", { commandId: "one", change: { kind: "rename", title: "  " } }));
  await assert.rejects(update("missing", { commandId: "one", change: { kind: "archive" } }), RuntimeFailure);
  assert.equal(executed.length, 0);
});
