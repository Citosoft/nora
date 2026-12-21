import assert from "node:assert/strict";
import test from "node:test";
import { sendChatIntro } from "@main/bots/direct/intro";
import { buildBotIntroInstruction, isBotIntroPrompt } from "@shared/bots/intro";
import { NORA_CHAT } from "@shared/bots/noraChat";
import { buildNoraWelcomeInstruction } from "@shared/bots/noraWelcome";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import { bot } from "../../shared/bots/fixtures";

test("sendChatIntro creates a direct chat and submits an intro prompt for the new bot", async () => {
  const commands: ConversationCommand[] = [];
  let seq = 0;
  const workspace = {
    id: "ws-1",
    name: "App",
    kind: "repository" as const,
    workspace: { projectId: "ws-1", environmentId: "local", checkoutId: "ws-1:root", path: "/tmp/app", branch: "main", access: "write" as const },
    checkouts: []
  };
  const ada = bot("ada", { kind: "global" }, { name: "Ada", role: "QA Lead" });

  const conversationId = await sendChatIntro({
    host: {
      summaries: () => [],
      execute: async (command) => {
        commands.push(command);
        return {
          commandId: command.commandId,
          conversationId: command.conversationId,
          cursor: ++seq,
          acceptedAt: "2026-12-10T13:00:00.000Z"
        };
      }
    },
    nextId: () => `id-${++seq}`,
    workspaces: () => [{ id: workspace.id, name: workspace.name, workspace: workspace.workspace }]
  }, ada, buildBotIntroInstruction(ada.name, ada.role), workspace);

  assert.ok(conversationId);
  assert.equal(commands.length, 2);
  assert.equal(commands[0].kind, "create");
  if (commands[0].kind === "create") {
    assert.deepEqual(commands[0].direct, { botId: "ada", workspaceId: "ws-1" });
  }
  assert.equal(commands[1].kind, "submit");
  if (commands[1].kind === "submit") {
    assert.equal(commands[1].conversationId, conversationId);
    assert.ok(isBotIntroPrompt(commands[1].instruction));
    assert.match(commands[1].instruction, /Ada/);
  }
});

test("Nora's welcome opens her global chat and submits a hidden greeting brief", async () => {
  const commands: ConversationCommand[] = [];
  let seq = 0;
  const workspace = { id: "personal", name: "Personal", kind: "personal" as const,
    workspace: { projectId: "personal", environmentId: "local", checkoutId: "personal:root", path: "/tmp/personal", branch: "main", access: "write" as const }, checkouts: [] };
  await sendChatIntro({
    host: { summaries: () => [], execute: async (command) => { commands.push(command);
      return { commandId: command.commandId, conversationId: command.conversationId, cursor: ++seq, acceptedAt: "2026-12-10T13:00:00.000Z" }; } },
    nextId: () => `id-${++seq}`,
    workspaces: () => [{ id: workspace.id, name: workspace.name, workspace: workspace.workspace }]
  }, NORA_CHAT, buildNoraWelcomeInstruction(), workspace);
  const [create, submit] = commands;
  assert.equal(create.kind === "create" && create.direct?.botId, "nora");
  assert.ok(submit.kind === "submit" && isBotIntroPrompt(submit.instruction));
  assert.ok(submit.kind === "submit" && /connectors/.test(submit.instruction) && /routines/.test(submit.instruction));
});
