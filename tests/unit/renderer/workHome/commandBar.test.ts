import { botMention, readCommandBar } from "@/components/app/logic/work-home/commandBar";
import type { CommandBarContext } from "@/components/app/types/work-home/workHome.types";
import assert from "node:assert/strict";
import test from "node:test";

const context: CommandBarContext = {
  bots: [{ id: "sales", name: "Sales", avatar: null }, { id: "sales-bot", name: "Sales Bot", avatar: null }, { id: "ops", name: "Ops", avatar: null }],
  definitions: [{ id: "weekly", name: "Weekly report" }, { id: "invoices", name: "Chase invoices" }]
};

test("plain text asks Nora and empty input does nothing", () => {
  assert.deepEqual(readCommandBar("  draft a reply ", context), { suggestions: [], intent: { kind: "ask", text: "draft a reply" } });
  assert.deepEqual(readCommandBar("   ", context), { suggestions: [], intent: null });
});

test("an @ token being typed suggests bots and sends nothing", () => {
  const state = readCommandBar("@sa", context);
  assert.deepEqual(state.suggestions.map((entry) => entry.id), ["sales", "sales-bot"]);
  assert.equal(state.intent, null);
  assert.equal(readCommandBar("@", context).suggestions.length, 3);
});

test("a finished mention asks that bot, preferring the longest matching name", () => {
  assert.deepEqual(readCommandBar("@Sales Bot summarise today", context).intent, { kind: "bot", botId: "sales-bot", text: "summarise today" });
  assert.deepEqual(readCommandBar("@sales summarise today", context).intent, { kind: "bot", botId: "sales", text: "summarise today" });
  assert.deepEqual(readCommandBar(`${botMention("Ops")}`, context).intent, { kind: "bot", botId: "ops", text: "" });
});

test("a / token suggests automations and runs only an exact name", () => {
  const typing = readCommandBar("/rep", context);
  assert.deepEqual(typing.suggestions.map((entry) => entry.id), ["weekly"]);
  assert.equal(typing.intent, null);
  assert.deepEqual(readCommandBar("/chase invoices", context).intent, { kind: "automation", definitionId: "invoices" });
  assert.equal(readCommandBar("/nothing", context).suggestions.length, 0);
});
