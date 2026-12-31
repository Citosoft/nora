// Minimal ACP agent over stdio (newline-delimited JSON-RPC 2.0) for adapter tests. Scenario: NORA_ACP_FIXTURE_MODE.
const { appendFileSync } = require("node:fs");

const mode = process.env.NORA_ACP_FIXTURE_MODE || "stream";
const log = process.env.NORA_ACP_FIXTURE_LOG;
let buffer = "";
let nextRequestId = 1000;
const pendingClientRequests = new Map();
let activePrompt = null;
let loadCount = 0;
let chatServer;

function send(message) { process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`); }
function reply(id, result) { send({ id, result }); }
function fail(id, code, message) { send({ id, error: { code, message } }); }
function update(sessionId, value) { send({ method: "session/update", params: { sessionId, update: value } }); }
function requestClient(method, params) {
  const id = nextRequestId++;
  send({ id, method, params });
  return new Promise((resolve) => pendingClientRequests.set(id, resolve));
}
function record(method) { if (log) appendFileSync(log, `${method}\n`); }

const setup = mode === "approval-auto-switch" ? {
  modes: {
    currentModeId: "default",
    availableModes: [
      { id: "default", name: "Default" },
      { id: "accept-edits", name: "Accept edits" },
      { id: "auto", name: "Auto" },
      { id: "plan", name: "Plan" }
    ]
  },
  configOptions: [
    { id: "model", name: "Model", category: "model", type: "select", currentValue: "m1", options: [{ value: "m1", name: "Model One" }, { value: "m2", name: "Model Two" }] }
  ]
} : {
  modes: { currentModeId: "ask", availableModes: [{ id: "ask", name: "Ask" }, { id: "code", name: "Code" }] },
  configOptions: [
    { id: "model", name: "Model", category: "model", type: "select", currentValue: "m1", options: [{ value: "m1", name: "Model One" }, { value: "m2", name: "Model Two" }] },
    { id: "effort", name: "Thinking", category: "thought_level", type: "select", currentValue: "low", options: [{ value: "low", name: "Low" }, { value: "high", name: "High" }] }
  ]
};

// A harness that supports HTTP MCP but has no built-in question tool.
async function askInChat() {
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const client = new Client({ name: "fixture", version: "1.0.0" });
  const headers = Object.fromEntries(chatServer.headers.map(({ name, value }) => [name, value]));
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(chatServer.url), { requestInit: { headers } }));
    if (!(await client.listTools()).tools.some((tool) => tool.name === "ask_user")) throw new Error("Missing ask_user");
    return await client.callTool({ name: "ask_user", arguments: { question: "Where?", options: ["Web", "Mobile"], multiple: true } });
  } finally { await client.close(); }
}

async function prompt(id, params) {
  const { sessionId } = params;
  activePrompt = { id, sessionId };
  if (log) appendFileSync(log, `prompt-text:${JSON.stringify(params.prompt[0].text)}\n`);
  if (mode === "chat-question") {
    const result = await askInChat();
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: result.content[0].text } });
    reply(id, { stopReason: result.isError ? "cancelled" : "end_turn" });
    activePrompt = null;
    return;
  }
  if (mode === "hold") return; // Answered by session/cancel.
  if (mode === "crash") { update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "partial" } }); setTimeout(() => process.exit(1), 20); return; }
  if (mode === "bg-early-end" || mode === "bg-cancel") {
    update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t1", title: "npm test", kind: "execute", status: "in_progress",
      rawInput: { CommandLine: "npm test", WaitMsBeforeAsync: 10000 } });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests..." } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  if (mode === "bg-daemon") {
    update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t1", title: "npm run dev", kind: "execute", status: "in_progress",
      rawInput: { CommandLine: "npm run dev", IsDaemon: true } });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Dev server started." } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  if (mode === "rich-updates") {
    update(sessionId, { sessionUpdate: "available_commands_update", availableCommands: [
      { name: "review", description: "Review changes", input: { hint: "file" } },
      { name: "compact", description: "Compact context" }
    ] });
    update(sessionId, { sessionUpdate: "usage_update", used: 4096, size: 128000, cost: { amount: 0.03, currency: "USD" } });
    update(sessionId, { sessionUpdate: "current_mode_update", currentModeId: "ask" });
    update(sessionId, { sessionUpdate: "config_option_update", configOptions: [
      { id: "model", name: "Model", category: "model", type: "select", currentValue: "m1", options: [{ value: "m1", name: "M1" }, { value: "m2", name: "M2" }] },
      { id: "effort", name: "Thinking", category: "thought_level", type: "select", currentValue: "low", options: [{ value: "low", name: "Low" }, { value: "high", name: "High" }] }
    ] });
    update(sessionId, { sessionUpdate: "session_info_update", title: "Agent Generated Title" });
    update(sessionId, { sessionUpdate: "compaction_update", compactionId: "cmp-1", status: "in_progress" });
    update(sessionId, { sessionUpdate: "compaction_summary_chunk", compactionId: "cmp-1", content: { type: "text", text: "Kept summary." } });
    update(sessionId, { sessionUpdate: "compaction_update", compactionId: "cmp-1", status: "completed" });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  if (mode === "fs-and-terminal") {
    const workPath = process.env.NORA_ACP_FIXTURE_WORK_PATH;
    const writeRes = await requestClient("fs/write_text_file", { sessionId, path: `${workPath}/note.txt`, content: "alpha\nbeta\ngamma" });
    const readRes = await requestClient("fs/read_text_file", { sessionId, path: `${workPath}/note.txt`, line: 2, limit: 1 });
    const term = await requestClient("terminal/create", { sessionId, command: process.execPath, args: ["-e", "process.stdout.write('hello-terminal')"], outputByteLimit: 100 });
    update(sessionId, { sessionUpdate: "tool_call", toolCallId: "term-tool", title: "Run script", kind: "execute", status: "in_progress",
      content: [{ type: "terminal", terminalId: term.terminalId }] });
    await requestClient("terminal/wait_for_exit", { sessionId, terminalId: term.terminalId });
    const termOut = await requestClient("terminal/output", { sessionId, terminalId: term.terminalId });
    await requestClient("terminal/release", { sessionId, terminalId: term.terminalId });
    update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "term-tool", status: "completed",
      content: [{ type: "terminal", terminalId: term.terminalId }] });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: JSON.stringify({ writeOk: !!writeRes, read: readRes.content, term: termOut.output }) } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  update(sessionId, { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "Thinking" } });
  if (mode === "cursor-question") {
    const response = await requestClient("cursor/ask_question", {
      toolCallId: "question-tool", title: "Choose an approach", questions: [
        { id: "approach", prompt: "Which approach?", options: [{ id: "simple", label: "Keep it simple" }] },
        { id: "targets", prompt: "Which targets?", allowMultiple: true, options: [{ id: "cli", label: "CLI" }, { id: "web", label: "Web" }] }
      ]
    });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: JSON.stringify(response) } });
    reply(id, { stopReason: response?.outcome?.outcome === "cancelled" ? "cancelled" : "end_turn" });
    activePrompt = null;
    return;
  }
  if (mode === "elicitation-question") {
    // No sessionId: the client routes the form to the sole active prompt.
    const response = await requestClient("elicitation/create", {
      mode: "form",
      requestId: "ask-1",
      message: "Pick a plan",
      requestedSchema: { type: "object", properties: {
        plan: { type: "string", title: "Which plan?", oneOf: [{ const: "small", title: "Small" }, { const: "large", title: "Large" }] },
        extras: { type: "array", title: "Extras", items: { type: "string", enum: ["tests", "docs"] } }
      } }
    });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: JSON.stringify(response) } });
    reply(id, { stopReason: response?.action === "cancel" ? "cancelled" : "end_turn" });
    activePrompt = null;
    return;
  }
  if (mode === "elicitation-confirm") {
    const response = await requestClient("elicitation/create", {
      mode: "form",
      sessionId,
      message: "Send draft message to @rpage?",
      requestedSchema: { type: "object", properties: {} }
    });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: JSON.stringify(response) } });
    reply(id, { stopReason: response?.action === "cancel" ? "cancelled" : "end_turn" });
    activePrompt = null;
    return;
  }
  update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t1", title: "List files", kind: "execute", status: "pending",
    rawInput: { command: "ls", apiToken: "secret-value" } });
  if (mode === "approval-auto-switch") {
    const first = await requestClient("session/request_permission", { sessionId,
      toolCall: { toolCallId: "t1", title: "Run echo one", kind: "execute", rawInput: { command: "echo one" } },
      options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }, { optionId: "deny", name: "Deny", kind: "reject_once" }] });
    const firstOutcome = first.outcome.outcome === "selected" ? first.outcome.optionId : "cancelled";
    if (firstOutcome === "cancelled") { reply(id, { stopReason: "cancelled" }); activePrompt = null; return; }
    update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "t1", status: "completed" });
    const second = await requestClient("session/request_permission", { sessionId,
      toolCall: { toolCallId: "t2", title: "Run echo two", kind: "execute", rawInput: { command: "echo two" } },
      options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }, { optionId: "deny", name: "Deny", kind: "reject_once" }] });
    const secondOutcome = second.outcome.outcome === "selected" ? second.outcome.optionId : "cancelled";
    if (secondOutcome === "cancelled") { reply(id, { stopReason: "cancelled" }); activePrompt = null; return; }
    update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "t2", status: "completed" });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `decisions:${firstOutcome},${secondOutcome}` } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  if (mode === "approval" || mode === "approval-hold") {
    const response = await requestClient("session/request_permission", { sessionId,
      toolCall: { toolCallId: "t1", title: "Run ls", kind: "execute", rawInput: { command: "ls" } },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }, { optionId: "always", name: "Always allow", kind: "allow_always" },
        { optionId: "no", name: "Deny", kind: "reject_once" }] });
    const outcome = response.outcome.outcome === "selected" ? response.outcome.optionId : "cancelled";
    if (outcome === "cancelled") { reply(id, { stopReason: "cancelled" }); activePrompt = null; return; }
    update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "t1", status: outcome === "no" ? "failed" : "completed" });
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `decision:${outcome}` } });
    reply(id, { stopReason: "end_turn" }); activePrompt = null; return;
  }
  update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "t1", status: "completed", content: [{ type: "content", content: { type: "text", text: "a.txt" } }] });
  update(sessionId, { sessionUpdate: "plan", entries: [{ content: "Read", priority: "high", status: "completed" }, { content: "Write", priority: "low", status: "in_progress" }] });
  update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Hel" } });
  update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "lo" } });
  reply(id, { stopReason: "end_turn" }); activePrompt = null;
}

function handle(message) {
  if (message.id !== undefined && message.method === undefined) {
    const resolve = pendingClientRequests.get(message.id);
    if (resolve) { pendingClientRequests.delete(message.id); resolve(message.result); }
    return;
  }
  record(message.method);
  const { id, method, params } = message;
  switch (method) {
    case "initialize":
      return reply(id, { protocolVersion: 1, agentCapabilities: {
        loadSession: mode.startsWith("bg-") || mode === "list-sessions" || mode === "chat-question",
        ...(mode === "chat-question" ? { mcpCapabilities: { http: true } } : {}),
        sessionCapabilities: {
          close: {},
          ...(mode === "rich-updates" ? { setTitle: {} } : {}),
          ...(mode === "list-sessions" ? { list: {} } : {}),
          ...(mode === "fork" ? { fork: {}, resume: {} } : {})
        }
      },
        authMethods: [{ id: "browser", name: "Sign in with browser" }], agentInfo: { name: "fixture", title: "Fixture Agent", version: "1.0.0" } });
    case "authenticate": return mode === "auth-rejected" ? fail(id, -32000, "This account type is not supported") : reply(id, {});
    case "session/new":
      if (mode === "chat-question") {
        chatServer = params.mcpServers.find((server) => server.name === "nora");
        setup.configOptions[0].options.push({ value: "opus", name: "Opus" });
        return reply(id, { sessionId: "session-1", ...setup });
      }
      if (log) appendFileSync(log, `mcp-servers:${JSON.stringify(params.mcpServers)}\n`);
      if (mode === "hang-new") return; // Never replies; cancelled by $/cancel_request on timeout.
      return mode === "auth" || mode === "auth-rejected" ? fail(id, -32000, "Authentication required") : reply(id, { sessionId: "session-1", ...setup });
    case "session/list":
      return reply(id, {
        sessions: [
          { sessionId: "ext-1", cwd: params.cwd, title: "External ACP Thread", updatedAt: "2026-10-21T09:00:00.000Z" }
        ]
      });
    case "session/set_title":
      if (log) appendFileSync(log, `set-title:${JSON.stringify(params)}\n`);
      return reply(id, {});
    case "session/fork":
      if (log) appendFileSync(log, `fork:${JSON.stringify(params)}\n`);
      return reply(id, { sessionId: `forked-from-${params.sessionId}`, ...setup });
    case "session/resume":
      if (log) appendFileSync(log, `resume:${JSON.stringify(params)}\n`);
      return reply(id, { ...setup });
    case "$/cancel_request":
      if (log) appendFileSync(log, `cancel-request:${JSON.stringify(params)}\n`);
      return;
    case "session/load": {
      if (mode === "chat-question") {
        chatServer = params.mcpServers.find((server) => server.name === "nora");
        return reply(id, { ...setup });
      }
      loadCount += 1;
      const sessionId = params.sessionId;
      update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Earlier turn" } });
      if (mode === "bg-cancel" || loadCount === 1) {
        update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t1", title: "npm test", kind: "execute", status: "failed",
          content: [{ type: "content", content: { type: "text", text: "" } }], rawOutput: { output: "" } });
        update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests..." } });
      } else {
        update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t1", title: "npm test", kind: "execute", status: "completed",
          content: [{ type: "content", content: { type: "text", text: "Command exited with code 0." } }] });
        update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests..." } });
        update(sessionId, { sessionUpdate: "tool_call", toolCallId: "t2", title: "npm run lint", kind: "execute", status: "completed",
          content: [{ type: "content", content: { type: "text", text: "lint clean" } }] });
        update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "All tests passed." } });
      }
      return reply(id, { ...setup });
    }
    case "session/close": return reply(id, {});
    case "session/set_mode":
      if (log) appendFileSync(log, `set-mode:${params.modeId}\n`);
      if (mode === "approval-auto-switch") update(params.sessionId, { sessionUpdate: "current_mode_update", currentModeId: params.modeId });
      return reply(id, {});
    case "session/set_config_option": return reply(id, { configOptions: setup.configOptions });
    case "session/prompt": return void prompt(id, params);
    case "session/cancel":
      // Pending permission requests are answered as cancelled by the client; the prompt reply confirms cancellation.
      if (activePrompt && mode === "hold") { reply(activePrompt.id, { stopReason: "cancelled" }); activePrompt = null; }
      return;
    default: if (id !== undefined) fail(id, -32601, "Method not found");
  }
}

process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (line) handle(JSON.parse(line));
  }
});
