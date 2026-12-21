import assert from "node:assert/strict";
import test from "node:test";
import { categorizeUsage } from "@main/org-server/usage/categorize";
import { buildUsageRecord, usageRecordId } from "@main/org-server/usage/record";
import { usageToolIdentity } from "@main/org-server/usage/toolIdentity";
import { usageRecordSchema } from "@shared/org-server/usage";
import type { UsageTool } from "@shared/types/org-server/usage.types";
import { snapshotBot } from "@shared/bots/snapshot";
import { bot } from "../../../shared/bots/fixtures";
import { toolItem, usageConversation, usageRun } from "./fixture";

const tool = (name: string, category: UsageTool["category"], calls = 1): UsageTool => ({ name, category, calls, failed: 0 });

test("connector tools are named server.tool; everything else only by its category", () => {
  assert.deepEqual(usageToolIdentity(toolItem("t1", "mcp__gmail__send_email", "integration")), { name: "gmail.send_email", category: "integration" });
  assert.deepEqual(usageToolIdentity(toolItem("t2", "update_contact", "integration", { details: { category: "integration", detail: "hubspot" } })),
    { name: "hubspot.update_contact", category: "integration" });
  assert.deepEqual(usageToolIdentity(toolItem("t3", "rm -rf ~/private/notes", "command")), { name: "command", category: "command" });
  assert.deepEqual(usageToolIdentity(toolItem("t4", "https://intranet.example.com/salaries", "integration")), { name: "integration", category: "integration" });
});

test("categories follow the most specific tool signal", () => {
  assert.equal(categorizeUsage([tool("gmail.send_email", "integration"), tool("command", "command")], "thread"), "communication");
  assert.equal(categorizeUsage([tool("hubspot.update_contact", "integration")], "bot"), "data");
  assert.equal(categorizeUsage([tool("hubspot.list_contacts", "integration")], "bot"), "research");
  assert.equal(categorizeUsage([tool("search", "search")], "thread"), "research");
  assert.equal(categorizeUsage([tool("command", "command"), tool("file", "file")], "thread"), "coding");
  assert.equal(categorizeUsage([tool("file", "file")], "thread"), "writing");
  assert.equal(categorizeUsage([], "thread"), "writing");
  assert.equal(categorizeUsage([], "task-import"), "automation");
  assert.equal(categorizeUsage([tool("agent", "agent")], "thread"), "other");
});

test("a settled run becomes a valid record carrying metadata only", () => {
  const record = buildUsageRecord({
    conversation: usageConversation(),
    run: usageRun("completed", { usage: { inputTokens: 1200, outputTokens: 300, cachedInputTokens: 800 }, cost: { amount: 0.05, currency: "USD" },
      servedModel: "claude-opus-5-5" }),
    tools: [tool("gmail.send_email", "integration", 2)]
  });
  assert.ok(record);
  assert.ok(usageRecordSchema.safeParse(record).success);
  assert.equal(record.id, usageRecordId("run-1"));
  assert.equal(record.model, "claude-opus-5-5", "the model that answered wins over the requested alias");
  assert.equal(record.category, "communication");
  assert.equal(record.summary, "Draft the Q4 customer update");
  assert.deepEqual(record.cost, { amount: 0.05, currency: "USD" });
  assert.ok(!JSON.stringify(record).includes("secret instruction text"), "the instruction never leaves the machine");
  assert.equal(buildUsageRecord({ conversation: usageConversation(), run: usageRun("running"), tools: [] }), null);
});

test("a bot's turn names the bot", () => {
  const conversation = usageConversation({ bot: snapshotBot(bot("writer", { kind: "global" }, { name: "Brand Writer" })) });
  const record = buildUsageRecord({ conversation, run: usageRun("failed"), tools: [] });
  assert.equal(record?.botName, "Brand Writer");
  assert.equal(record?.origin, "bot");
  assert.equal(record?.outcome, "failed");
});
