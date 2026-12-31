import { noAttachments } from "../../helpers/attachments";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { ACP_ALLOW_AND_AUTO } from "@main/providers/acp/sessionControls";
import { AcpAdapter } from "@main/providers/acp/adapter";
import { EffectWorker } from "@main/execution/effectWorker";
import { ProviderRegistry } from "@main/execution/providerRegistry";
import type { ConversationEngine } from "@main/execution/engine";
import type { McpServer } from "@agentclientprotocol/sdk";
import type { AcpContinuationTiming } from "@main/types/execution/acp.types";
import type { NoraRunContextResolver } from "@main/types/nora-tools/noraTools.types";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { AcpProviderKind } from "@shared/types/provider/providerKind.types";
import { timelineItemSchema } from "@shared/conversations/contracts";
import { fixture } from "./fixture";
import { createNoraToolServer } from "@main/nora-tools/server";
import { conversation, noraFixture } from "../nora-tools/fixture";
import { bot } from "../../shared/bots/fixtures";
import { snapshotBot } from "@shared/bots/snapshot";

const agent = join(process.cwd(), "tests/unit/main/execution/fixtures/acpAgent.cjs");
const now = () => "2026-10-21T10:00:00.000Z";
const binding: ProviderBinding = { kind: "opencode", instanceId: "local", model: "m2", reasoning: "high", permissionPolicy: "code" };
const workspace = { environmentId: "local", projectId: "p", checkoutId: "c", path: "/tmp", branch: "main", access: "read" as const };

function harness(t: TestContext, mode: string, continuation?: AcpContinuationTiming, kind: AcpProviderKind = "opencode", runContext?: NoraRunContextResolver) {
  const directory = mkdtempSync(join(tmpdir(), "nora-acp-"));
  const log = join(directory, "calls.log");
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const adapter = new AcpAdapter({ attachments: noAttachments, kind, instanceId: "local", label: kind === "cursor" ? "Cursor" : kind === "antigravity" ? "Antigravity" : "OpenCode", executable: process.execPath, args: [agent],
    environment: { NORA_ACP_FIXTURE_MODE: mode, NORA_ACP_FIXTURE_LOG: log }, now, setupTimeoutMs: 5000, ...(continuation ? { continuation } : {}), ...(runContext ? { runContext } : {}) });
  const calls = (): string[] => { try { return readFileSync(log, "utf8").trim().split("\n").filter(Boolean); } catch { return []; } };
  return { adapter, calls };
}

function waitFor(engine: ConversationEngine, state: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let unsubscribe = (): void => {};
    let settled = false;
    const timer = setTimeout(() => { unsubscribe(); reject(new Error(`Timed out awaiting ${state}`)); }, 5000);
    unsubscribe = engine.subscribe({ after: engine.snapshot("conversation")?.cursor ?? 0, conversationId: "conversation", onError: reject, onEvent: (event) => {
      if (!settled && event.payload.kind === "run" && event.payload.run.state === state) { settled = true; clearTimeout(timer); unsubscribe(); resolve(); }
    } });
    if (settled) unsubscribe();
  });
}

test("ACP catalog reads models, reasoning and modes from a probe session without prompting", async (t) => {
  const { adapter, calls } = harness(t, "stream");
  try {
    const result = await adapter.catalog(workspace);
    assert.equal(result.status, "available");
    if (result.status !== "available") return;
    assert.deepEqual(result.catalog.models.map((model) => [model.id, model.reasoningEfforts]), [["m1", ["low", "high"]], ["m2", ["low", "high"]]]);
    assert.deepEqual(result.catalog.policies, [{ id: "ask", label: "Ask" }, { id: "code", label: "Code" }]);
    assert.equal(result.catalog.authentication, "present");
    assert.equal(result.catalog.capabilities.questions, true, "ACP form elicitation gives every agent structured questions");
    assert.equal(result.catalog.capabilities.resume, false, "the fixture agent cannot load or resume sessions");
    assert.ok(!calls().includes("session/prompt"));
  } finally { await adapter.close(); }
});

test("ACP account reads sign-in state through session setup and reports auth-required as signed out", async (t) => {
  const signedIn = harness(t, "stream");
  const signedOut = harness(t, "auth");
  const rejected = harness(t, "auth-rejected");
  try {
    assert.deepEqual(await rejected.adapter.account({ kind: "login" }), { kind: "unavailable", message: "OpenCode sign-in failed: This account type is not supported" });
    assert.deepEqual(await signedIn.adapter.account({ kind: "read" }), { kind: "account", account: { state: "signed-in", method: "Fixture Agent", label: null }, loginMethods: [] });
    assert.deepEqual(await signedOut.adapter.account({ kind: "read" }), { kind: "account", account: { state: "signed-out" }, loginMethods: [] });
    assert.deepEqual(await signedOut.adapter.account({ kind: "login" }), { kind: "login-started" });
    const again = await signedOut.adapter.account({ kind: "read" });
    assert.equal(again.kind === "account" && again.login, "completed", "the agent finished its own sign-in");
  } finally { await signedIn.adapter.close(); await signedOut.adapter.close(); await rejected.adapter.close(); }
});

test("ACP turns apply the selected controls, stream one assistant message and settle tools and plans", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "stream");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const done = waitFor(f.engine, "completed");
    await worker.runNext(["start"]); await done;
    const snapshot = f.snapshot();
    assert.equal(snapshot.conversation.nativeConversationId, "session-1");
    for (const item of snapshot.items) timelineItemSchema.parse(item);
    const messages = snapshot.items.filter((item) => item.kind === "message" && item.role === "assistant");
    assert.equal(messages.length, 1);
    assert.ok(messages[0].kind === "message" && messages[0].text === "Hello" && messages[0].complete);
    const reasoning = snapshot.items.find((item) => item.kind === "reasoning");
    assert.ok(reasoning?.kind === "reasoning" && reasoning.text === "Thinking" && reasoning.complete);
    const tool = snapshot.items.find((item) => item.kind === "tool");
    assert.ok(tool?.kind === "tool");
    assert.equal(tool.state, "completed");
    assert.equal(tool.output, "a.txt");
    assert.equal(tool.details?.category, "command");
    assert.ok(tool.details?.input?.includes("[redacted]") && !tool.details.input.includes("secret-value"));
    const plan = snapshot.items.find((item) => item.kind === "plan");
    assert.deepEqual(plan?.kind === "plan" && plan.steps, [{ text: "Read", state: "completed" }, { text: "Write", state: "running" }]);
    assert.deepEqual(calls().filter((call) => call.startsWith("session/")),
      ["session/new", "session/set_mode", "session/set_config_option", "session/set_config_option", "session/prompt"]);
  } finally { await registry.close(); }
});

for (const [optionId, expected] of [["yes", "completed"], ["no", "failed"]] as const) {
  test(`ACP permission requests become approvals and return the chosen option (${optionId})`, async (t) => {
    const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
    const { adapter } = harness(t, "approval");
    const registry = new ProviderRegistry(); registry.register(adapter);
    const worker = new EffectWorker(f.engine, registry);
    try {
      const awaiting = waitFor(f.engine, "awaiting-approval");
      const turn = worker.runNext(["start"]);
      await awaiting;
      const request = f.snapshot().requests[0];
      assert.equal(request.kind, "approval");
      if (request.kind !== "approval") return;
      assert.deepEqual(request.options.map((option) => [option.id, option.intent, option.scope]),
        [["yes", "allow", "once"], ["always", "allow", "persistent"], ["no", "deny", "once"]]);
      assert.equal(request.details?.kind, "command");
      const completed = waitFor(f.engine, "completed");
      f.command({ kind: "respond", commandId: "answer", conversationId: "conversation", requestId: request.id, response: { kind: "approval", optionId } });
      await worker.runNext(["respond"]); await turn; await completed;
      const snapshot = f.snapshot();
      assert.equal(snapshot.requests[0].status, "resolved");
      assert.equal(snapshot.items.find((item) => item.kind === "tool")?.kind === "tool" && snapshot.items.find((item) => item.kind === "tool")?.state, expected);
      assert.ok(snapshot.items.some((item) => item.kind === "message" && item.text === `decision:${optionId}`));
    } finally { await registry.close(); }
  });
}

for (const interrupt of [false, true]) {
  test(`Cursor ACP questions ${interrupt ? "are cancelled when interrupted" : "return the selected option IDs"}`, async (t) => {
    const f = fixture(t); f.create("conversation", "checkout", { ...binding, kind: "cursor" }); f.submit();
    const { adapter } = harness(t, "cursor-question", undefined, "cursor");
    const registry = new ProviderRegistry(); registry.register(adapter);
    const worker = new EffectWorker(f.engine, registry);
    try {
      assert.equal(adapter.capabilities.questions, true);
      const awaiting = waitFor(f.engine, "awaiting-input");
      const turn = worker.runNext(["start"]);
      await awaiting;
      const request = f.snapshot().requests[0];
      assert.ok(request.kind === "question");
      assert.equal(request.title, "Choose an approach");
      assert.deepEqual(request.questions, [
        { id: "approach", text: "Which approach?", options: ["Keep it simple"], multiple: false, allowOther: false },
        { id: "targets", text: "Which targets?", options: ["CLI", "Web"], multiple: true, allowOther: false }
      ]);
      const finished = waitFor(f.engine, interrupt ? "interrupted" : "completed");
      if (interrupt) {
        f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
        await worker.runNext(["interrupt"]);
      } else {
        f.command({ kind: "respond", commandId: "answer", conversationId: "conversation", requestId: request.id,
          response: { kind: "question", answers: { approach: ["Keep it simple"], targets: ["CLI", "Web"] } } });
        await worker.runNext(["respond"]);
      }
      await turn; await finished;
      const expected = interrupt ? { outcome: "cancelled" } : { outcome: "answered", answers: [
        { questionId: "approach", selectedOptionIds: ["simple"] }, { questionId: "targets", selectedOptionIds: ["cli", "web"] }
      ] };
      assert.ok(f.snapshot().items.some((item) => item.kind === "message" && item.text === JSON.stringify({ outcome: expected })));
    } finally { await registry.close(); }
  });
}

test("ACP interrupt answers pending permissions as cancelled and finishes interrupted", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter } = harness(t, "approval-hold");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const awaiting = waitFor(f.engine, "awaiting-approval");
    const turn = worker.runNext(["start"]);
    await awaiting;
    const interrupted = waitFor(f.engine, "interrupted");
    f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
    await worker.runNext(["interrupt"]); await turn; await interrupted;
    assert.equal(f.snapshot().runs[0].state, "interrupted");
  } finally { await registry.close(); }
});

test("ACP interrupt of a running prompt sends session/cancel and the cancelled stop reason confirms it", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "hold");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const running = waitFor(f.engine, "running");
    const turn = worker.runNext(["start"]);
    await running;
    const interrupted = waitFor(f.engine, "interrupted");
    f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
    await worker.runNext(["interrupt"]); await turn; await interrupted;
    assert.ok(calls().includes("session/cancel"));
  } finally { await registry.close(); }
});

test("ACP agent exit during a turn leaves the run recovering, and reconcile never resends the prompt", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "crash");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const recovering = waitFor(f.engine, "recovering");
    await worker.runNext(["start"]); await recovering;
    assert.ok(f.snapshot().items.every((item) => item.kind !== "tool" || item.state !== "running"));
    f.engine.recover(); await worker.runNext(["reconcile"]);
    assert.equal(f.snapshot().runs[0].state, "recovering");
    assert.equal(calls().filter((call) => call === "session/prompt").length, 1);
  } finally { await registry.close(); }
});

test("ACP auth-required during setup fails the run with an authentication failure before any prompt", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "auth");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const failed = waitFor(f.engine, "failed");
    await worker.runNext(["start"]); await failed;
    assert.equal(f.snapshot().runs[0].failure?.code, "authentication");
    assert.ok(!calls().includes("session/prompt"));
  } finally { await registry.close(); }
});

test("workflow stages fail before prompting when Nora's reporting tools are unavailable for the run", async (t) => {
  const f = fixture(t);
  f.command({ kind: "create", commandId: "create", conversationId: "conversation", title: "Work", parentId: null, provider: binding,
    source: { kind: "workflow", projectId: "project", runId: "workflow", stageId: "implementation" }, workspace: { ...workspace, access: "write" } });
  f.submit();
  const { adapter, calls } = harness(t, "stream"); const registry = new ProviderRegistry(); registry.register(adapter);
  try {
    const failed = waitFor(f.engine, "failed"); await new EffectWorker(f.engine, registry).runNext(["start"]); await failed;
    assert.match(f.snapshot().runs[0].failure?.message ?? "", /workflow reporting tools are unavailable/);
    assert.equal(calls().includes("session/prompt"), false);
  } finally { await registry.close(); }
});

const runContext = (tools: boolean): NoraRunContextResolver => async () => ({
  tools: tools ? { url: "http://127.0.0.1:1/mcp", token: "secret-token" } : null, connectors: [],
  toolGuidance: "Call start_thread to delegate.", guidance: "Your saved notes: tabs over spaces", turnNotes: null });

async function runOnce(t: TestContext, tools: boolean): Promise<{ servers: McpServer[]; prompt: string }> {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "stream", undefined, "opencode", runContext(tools));
  const registry = new ProviderRegistry(); registry.register(adapter);
  try {
    const done = waitFor(f.engine, "completed");
    await new EffectWorker(f.engine, registry).runNext(["start"]); await done;
  } finally { await registry.close(); }
  const logged = (prefix: string): string => calls().find((line) => line.startsWith(prefix))?.slice(prefix.length) ?? "null";
  return { servers: JSON.parse(logged("mcp-servers:")) as McpServer[], prompt: JSON.parse(logged("prompt-text:")) as string };
}

test("ACP agents without HTTP MCP get Nora's tools through a stdio bridge, with the token only in its environment", async (t) => {
  const { servers, prompt } = await runOnce(t, true);
  assert.equal(servers.length, 1);
  const nora = servers[0];
  assert.ok(!("type" in nora), "a stdio server");
  if ("type" in nora) return;
  assert.equal(nora.name, "nora");
  assert.ok(!JSON.stringify([nora.command, ...nora.args]).includes("secret-token"), "the token never reaches argv");
  assert.deepEqual(nora.env.find((variable) => variable.name === "NORA_MCP_BRIDGE_TOKEN")?.value, "secret-token");
  assert.match(prompt, /Call start_thread to delegate\.[\s\S]*Your saved notes: tabs over spaces/);
});

test("ACP sessions without Nora's server keep the saved context but drop Nora's tool guidance", async (t) => {
  const { servers, prompt } = await runOnce(t, false);
  assert.deepEqual(servers, []);
  assert.match(prompt, /Your saved notes: tabs over spaces/);
  assert.doesNotMatch(prompt, /start_thread/);
});

test("ACP does not silently run a read-only worker through an agent whose tools Nora cannot sandbox", async (t) => {
  const f = fixture(t);
  f.command({ kind: "create", commandId: "create", conversationId: "conversation", title: "Worker", parentId: null, provider: binding,
    source: { kind: "worker" }, workspace: { ...workspace, access: "read" } });
  f.submit();
  const { adapter, calls } = harness(t, "stream"); const registry = new ProviderRegistry(); registry.register(adapter);
  try {
    const failed = waitFor(f.engine, "failed"); await new EffectWorker(f.engine, registry).runNext(["start"]); await failed;
    assert.equal(f.snapshot().runs[0].failure?.code, "unsupported");
    assert.match(f.snapshot().runs[0].failure?.message ?? "", /cannot enforce read-only execution/);
    assert.equal(calls().includes("session/prompt"), false);
  } finally { await registry.close(); }
});

test("ACP waits for backgrounded tools after an early end_turn and streams the continuation into the same turn", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "bg-early-end", { pollIntervalMs: 15, messageSettleMs: 30, thinkingSettleMs: 200, runningToolTimeoutMs: 1000 });
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const done = waitFor(f.engine, "completed");
    await worker.runNext(["start"]); await done;
    const snapshot = f.snapshot();
    for (const item of snapshot.items) timelineItemSchema.parse(item);
    const tools = snapshot.items.filter((item) => item.kind === "tool");
    assert.equal(tools.length, 2);
    assert.equal(tools[0].state, "completed");
    assert.match(tools[0].output, /Command exited with code 0/);
    assert.equal(tools[1].state, "completed");
    assert.equal(tools[1].output, "lint clean");
    const messages = snapshot.items.filter((item) => item.kind === "message" && item.role === "assistant");
    assert.deepEqual(messages.map((item) => item.kind === "message" && item.text), ["Running tests...", "All tests passed."]);
    assert.ok(messages.every((item) => item.kind === "message" && item.complete));
    assert.ok(calls().includes("session/load"));
  } finally { await registry.close(); }
});

test("ACP does not hold a turn open for an explicit daemon tool", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "bg-daemon", { pollIntervalMs: 15, messageSettleMs: 30 });
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const done = waitFor(f.engine, "completed");
    await worker.runNext(["start"]); await done;
    assert.equal(calls().includes("session/load"), false);
    const messages = f.snapshot().items.filter((item) => item.kind === "message" && item.role === "assistant");
    assert.deepEqual(messages.map((item) => item.kind === "message" && item.text), ["Dev server started."]);
  } finally { await registry.close(); }
});

test("ACP interrupt cancels waiting on background continuation and sends session/cancel", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter, calls } = harness(t, "bg-cancel", { pollIntervalMs: 25, runningToolTimeoutMs: 10_000 });
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const running = waitFor(f.engine, "running");
    const turn = worker.runNext(["start"]);
    await running;
    // Wait briefly until the turn has entered session/load polling after end_turn.
    const deadline = Date.now() + 2000;
    while (!calls().includes("session/load") && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 15));
    assert.ok(calls().includes("session/load"));
    const interrupted = waitFor(f.engine, "interrupted");
    f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
    await worker.runNext(["interrupt"]); await turn; await interrupted;
    assert.equal(f.snapshot().runs[0].state, "interrupted");
    const cancelDeadline = Date.now() + 500;
    while (!calls().includes("session/cancel") && Date.now() < cancelDeadline) await new Promise((resolve) => setTimeout(resolve, 15));
    assert.ok(calls().includes("session/cancel"));
    const tool = f.snapshot().items.find((item) => item.kind === "tool");
    assert.equal(tool?.kind === "tool" && tool.state, "interrupted");
  } finally { await registry.close(); }
});

test("Grok chat with an Opus model discovers ask_user, receives the choices and cancels a resumed question", async (t) => {
  const f = fixture(t);
  const provider = { ...binding, kind: "grok" as const, model: "opus" };
  const ada = snapshotBot(bot("ada", { kind: "global" }, { binding: provider }));
  f.engine.execute({ kind: "create", commandId: "create", conversationId: "conversation", title: "Chat task", parentId: "dm",
    botId: ada.botId, workspace: { ...workspace, access: "write" }, provider }, { bot: ada });
  const registry = new ProviderRegistry();
  const nora = noraFixture({ chatQuestionFor: ({ id, provider }) => registry.resolve(provider.kind, provider.instanceId).chatQuestionFor?.(id) });
  nora.conversations.set("dm", conversation("dm", { direct: { botId: ada.botId, name: ada.name, role: ada.role, avatar: ada.avatar,
    scope: { kind: "global" }, workspaceId: workspace.projectId, retiredAt: null } }));
  nora.conversations.set("conversation", f.snapshot().conversation);
  const server = createNoraToolServer(nora.deps);
  const { adapter, calls } = harness(t, "chat-question", undefined, "grok", async (thread) => ({
    tools: await server.resolve(thread), connectors: [], toolGuidance: null, guidance: null, turnNotes: null
  }));
  registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    for (const runId of ["first", "resume"]) {
      f.submit(runId);
      const waiting = waitFor(f.engine, "awaiting-input");
      const turn = worker.runNext(["start"]);
      await waiting;
      assert.match(calls().filter((line) => line.startsWith("prompt-text:")).at(-1) ?? "", /ask_user/);
      assert.equal(adapter.chatQuestionFor("another-thread"), undefined);
      const request = f.snapshot().requests.find((entry) => entry.runId === runId);
      assert.ok(request?.kind === "question");
      assert.deepEqual(request.questions, [{ id: "choice", text: "Where?", options: ["Web", "Mobile"], multiple: true }]);
      const done = waitFor(f.engine, runId === "first" ? "completed" : "interrupted");
      if (runId === "first") {
        f.command({ kind: "respond", commandId: "answer", conversationId: "conversation", requestId: request.id,
          response: { kind: "question", answers: { choice: ["Web", "Mobile"] } } });
        await worker.runNext(["respond"]);
      } else {
        f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId });
        await worker.runNext(["interrupt"]);
      }
      await turn; await done;
      assert.equal(adapter.chatQuestionFor("conversation"), undefined);
      await worker.runNext(["review"]);
    }
    assert.ok(f.snapshot().items.some((item) => item.kind === "message" && item.text === JSON.stringify({ answers: ["Web", "Mobile"] })));
    assert.ok(calls().includes("session/load"));
    assert.equal(f.store.header("conversation")?.pendingRequests.length, 0);
  } finally { await registry.close(); await server.close(); }
});

test("ACP elicitation/create confirmation form becomes a Confirm/Decline approval and returns accept", async (t) => {
  const f = fixture(t); f.create("conversation", "checkout", binding); f.submit();
  const { adapter } = harness(t, "elicitation-confirm");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const awaiting = waitFor(f.engine, "awaiting-approval");
    const turn = worker.runNext(["start"]);
    await awaiting;
    const request = f.snapshot().requests[0];
    assert.equal(request.kind, "approval");
    assert.equal(request.title, "Send draft message to @rpage?");
    const completed = waitFor(f.engine, "completed");
    f.command({ kind: "respond", commandId: "confirm", conversationId: "conversation", requestId: request.id, response: { kind: "approval", optionId: "accept" } });
    await worker.runNext(["respond"]); await turn; await completed;
    assert.ok(f.snapshot().items.some((item) => item.kind === "message" && item.text === JSON.stringify({ action: "accept", content: {} })));
  } finally { await registry.close(); }
});

test("Every ACP agent reports structured question support, not only Cursor", (t) => {
  for (const kind of ["opencode", "antigravity", "cursor"] as const) assert.equal(harness(t, "stream", undefined, kind).adapter.capabilities.questions, true, kind);
});

for (const interrupt of [false, true]) {
  test(`Antigravity ACP elicitation questions get question-mode guidance and ${interrupt ? "cancel only when interrupted" : "return the selected values"}`, async (t) => {
    const f = fixture(t); f.create("conversation", "checkout", { ...binding, kind: "antigravity" }); f.submit();
    const { adapter, calls } = harness(t, "elicitation-question", undefined, "antigravity");
    const registry = new ProviderRegistry(); registry.register(adapter);
    const worker = new EffectWorker(f.engine, registry);
    try {
      const awaiting = waitFor(f.engine, "awaiting-input");
      const turn = worker.runNext(["start"]);
      await awaiting;
      const promptLine = calls().find((line) => line.startsWith("prompt-text:"));
      assert.ok(promptLine);
      const promptText: unknown = JSON.parse(promptLine.slice("prompt-text:".length));
      assert.equal(typeof promptText, "string");
      assert.match(String(promptText), /interactive question widgets from ACP form elicitation/, "agents without an ACP system prompt get the guidance in the first message");
      const request = f.snapshot().requests[0];
      assert.ok(request.kind === "question");
      assert.equal(request.status, "pending");
      assert.deepEqual(request.questions, [
        { id: "plan", text: "Which plan?", options: ["Small", "Large"], multiple: false, allowOther: false, required: false },
        { id: "extras", text: "Extras", options: ["tests", "docs"], multiple: true, allowOther: false, required: false }
      ]);
      const finished = waitFor(f.engine, interrupt ? "interrupted" : "completed");
      if (interrupt) {
        f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
        await worker.runNext(["interrupt"]);
      } else {
        f.command({ kind: "respond", commandId: "answer", conversationId: "conversation", requestId: request.id,
          response: { kind: "question", answers: { plan: ["Large"], extras: ["tests", "docs"] } } });
        await worker.runNext(["respond"]);
      }
      await turn; await finished;
      const expected = interrupt ? { action: "cancel" } : { action: "accept", content: { plan: "large", extras: ["tests", "docs"] } };
      assert.ok(f.snapshot().items.some((item) => item.kind === "message" && item.text === JSON.stringify(expected)));
    } finally { await registry.close(); }
  });
}

test("ACP adapter handles usage_update, mode/config sync, session_info_update, compaction, available_commands and set_title", async (t) => {
  const f = fixture(t);
  f.command({
    kind: "create", commandId: "create-rich", conversationId: "conversation", title: "Run analysis", parentId: null, provider: binding,
    workspace: { environmentId: "local", projectId: "project", checkoutId: "checkout", path: "/test/checkout", branch: "main", access: "write" }
  });
  f.command({ kind: "submit", commandId: "submit-rich", conversationId: "conversation", runId: "run", instruction: "Run analysis" });
  const { adapter, calls } = harness(t, "rich-updates");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const done = waitFor(f.engine, "completed");
    await worker.runNext(["start"]); await done;
    const snap = f.snapshot();
    assert.equal(snap.conversation.context?.usedTokens, 4096);
    assert.equal(snap.conversation.context?.windowTokens, 128000);
    assert.deepEqual(snap.runs[0].cost, { amount: 0.03, currency: "USD" }, "a new session's running cost is this turn's share");
    assert.equal(snap.conversation.provider.permissionPolicy, "ask");
    assert.equal(snap.conversation.provider.model, "m1");
    assert.equal(snap.conversation.provider.reasoning, "low");
    assert.equal(snap.conversation.title, "Agent Generated Title");
    const milestone = snap.items.find((item) => item.kind === "milestone");
    assert.ok(milestone?.kind === "milestone" && milestone.text === "Context compacted: Kept summary.");
    assert.deepEqual(adapter.availableCommands("session-1"), [
      { name: "review", description: "Review changes", inputHint: "file" },
      { name: "compact", description: "Compact context", inputHint: null }
    ]);
    // Echo of agent's own title is suppressed; a new user rename is pushed via session/set_title.
    await adapter.setTitle("session-1", "Agent Generated Title");
    assert.ok(!calls().some((line) => line.startsWith("set-title:")));
    await adapter.setTitle("session-1", "User Renamed Thread");
    assert.ok(calls().some((line) => line === `set-title:${JSON.stringify({ sessionId: "session-1", title: "User Renamed Thread" })}`));
  } finally { await registry.close(); }
});

test("ACP adapter serves workspace-contained fs and terminal capabilities and surfaces terminal output in tool items", async (t) => {
  const workDir = mkdtempSync(join(tmpdir(), "nora-acp-work-"));
  t.after(() => rmSync(workDir, { recursive: true, force: true }));
  const f = fixture(t);
  f.command({
    kind: "create", commandId: "create-fs", conversationId: "conversation", title: "FS test", parentId: null, provider: binding,
    workspace: { environmentId: "local", projectId: "project", checkoutId: "checkout", path: workDir, branch: "main", access: "write" }
  });
  f.submit();
  const directory = mkdtempSync(join(tmpdir(), "nora-acp-log-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const adapter = new AcpAdapter({
    attachments: noAttachments, kind: "opencode", instanceId: "local", label: "OpenCode",
    executable: process.execPath, args: [agent],
    environment: { NORA_ACP_FIXTURE_MODE: "fs-and-terminal", NORA_ACP_FIXTURE_LOG: join(directory, "calls.log"), NORA_ACP_FIXTURE_WORK_PATH: workDir },
    now, setupTimeoutMs: 5000
  });
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const done = waitFor(f.engine, "completed");
    await worker.runNext(["start"]); await done;
    const snap = f.snapshot();
    const msg = snap.items.find((item) => item.kind === "message" && item.role === "assistant");
    assert.ok(msg?.kind === "message");
    assert.deepEqual(JSON.parse(msg.text), { writeOk: true, read: "beta", term: "hello-terminal" });
    const tool = snap.items.find((item) => item.kind === "tool");
    assert.ok(tool?.kind === "tool" && tool.state === "completed" && tool.output === "hello-terminal");
  } finally { await registry.close(); }
});

test("ACP adapter sends $/cancel_request when a setup request times out", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "nora-acp-timeout-"));
  const log = join(directory, "calls.log");
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const adapter = new AcpAdapter({
    attachments: noAttachments, kind: "opencode", instanceId: "local", label: "OpenCode",
    executable: process.execPath, args: [agent],
    environment: { NORA_ACP_FIXTURE_MODE: "hang-new", NORA_ACP_FIXTURE_LOG: log },
    now, setupTimeoutMs: 600
  });
  try {
    const result = await adapter.catalog(workspace);
    assert.equal(result.status, "unavailable");
    // Give the fixture process a brief moment to flush the $/cancel_request log line under load.
    let lines: string[] = [];
    const deadline = Date.now() + 500;
    while (Date.now() < deadline) {
      try {
        lines = readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
        if (lines.some((line) => line.startsWith("cancel-request:"))) break;
      } catch {
        // Log file not flushed yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(lines.some((line) => line.startsWith("cancel-request:")), `expected $/cancel_request in log, got: ${lines.join(", ")}`);
  } finally { await adapter.close(); }
});

test("ACP adapter lists external sessions when agent advertises sessionCapabilities.list", async (t) => {
  const listDir = mkdtempSync(join(tmpdir(), "nora-acp-list-"));
  t.after(() => rmSync(listDir, { recursive: true, force: true }));
  const listWorkspace = { ...workspace, path: listDir };
  const listed = harness(t, "list-sessions");
  const unsupported = harness(t, "stream");
  try {
    const sessions = await listed.adapter.externalSessions.list(listWorkspace);
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].id, "ext-1");
    assert.equal(sessions[0].title, "External ACP Thread");
    assert.equal(sessions[0].providerKind, "opencode");

    const empty = await unsupported.adapter.externalSessions.list(listWorkspace);
    assert.deepEqual(empty, []);
  } finally {
    await listed.adapter.close();
    await unsupported.adapter.close();
  }
});

test("ACP approval in confirmation mode offers Allow and switch to Auto, switches live mode and drops the option on later prompts", async (t) => {
  const f = fixture(t);
  f.create("conversation", "checkout", { kind: "antigravity", instanceId: "local", model: "m1", reasoning: null, permissionPolicy: "default" });
  f.submit();
  const { adapter, calls } = harness(t, "approval-auto-switch", undefined, "antigravity");
  const registry = new ProviderRegistry(); registry.register(adapter);
  const worker = new EffectWorker(f.engine, registry);
  try {
    const firstAwaiting = waitFor(f.engine, "awaiting-approval");
    const turn = worker.runNext(["start"]);
    await firstAwaiting;
    const firstRequest = f.snapshot().requests[0];
    assert.equal(firstRequest.kind, "approval");
    if (firstRequest.kind !== "approval") return;
    assert.deepEqual(firstRequest.options.map((option) => [option.id, option.label, option.switchesPolicy]), [
      ["allow", "Allow", undefined],
      [ACP_ALLOW_AND_AUTO, "Allow and switch to Auto", "auto"],
      ["deny", "Deny", undefined]
    ]);
    const secondAwaiting = waitFor(f.engine, "awaiting-approval");
    f.command({ kind: "respond", commandId: "answer-1", conversationId: "conversation", requestId: firstRequest.id,
      response: { kind: "approval", optionId: ACP_ALLOW_AND_AUTO } });
    assert.equal(f.snapshot().conversation.provider.permissionPolicy, "auto");
    await worker.runNext(["respond"]);
    await secondAwaiting;
    const secondRequest = f.snapshot().requests[1];
    assert.equal(secondRequest.kind, "approval");
    if (secondRequest.kind !== "approval") return;
    assert.deepEqual(secondRequest.options.map((option) => [option.id, option.switchesPolicy]), [
      ["allow", undefined],
      ["deny", undefined]
    ]);
    const completed = waitFor(f.engine, "completed");
    f.command({ kind: "respond", commandId: "answer-2", conversationId: "conversation", requestId: secondRequest.id,
      response: { kind: "approval", optionId: "allow" } });
    await worker.runNext(["respond"]);
    await turn;
    await completed;
    assert.equal(f.snapshot().conversation.provider.permissionPolicy, "auto");
    assert.ok(calls().includes("set-mode:auto"), `expected set-mode:auto in log, got: ${calls().join(", ")}`);
    assert.ok(f.snapshot().items.some((item) => item.kind === "message" && item.text === "decisions:allow,allow"));
  } finally { await registry.close(); }
});

test("ACP approval already in Auto or Plan mode does not offer Allow and switch to Auto", async (t) => {
  for (const modeId of ["auto", "plan"] as const) {
    const f = fixture(t);
    f.create("conversation", "checkout", { kind: "antigravity", instanceId: "local", model: "m1", reasoning: null, permissionPolicy: modeId });
    f.submit();
    const { adapter } = harness(t, "approval-auto-switch", undefined, "antigravity");
    const registry = new ProviderRegistry(); registry.register(adapter);
    const worker = new EffectWorker(f.engine, registry);
    try {
      const awaiting = waitFor(f.engine, "awaiting-approval");
      const turn = worker.runNext(["start"]);
      await awaiting;
      const request = f.snapshot().requests[0];
      assert.equal(request.kind, "approval");
      if (request.kind === "approval") {
        assert.deepEqual(request.options.map((option) => option.id), ["allow", "deny"], `mode=${modeId}`);
      }
      f.command({ kind: "interrupt", commandId: "stop", conversationId: "conversation", runId: "run" });
      await worker.runNext(["interrupt"]);
      await turn;
    } finally { await registry.close(); }
  }
});
