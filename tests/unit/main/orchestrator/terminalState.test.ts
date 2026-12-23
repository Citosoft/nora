import { createInitialState } from "@main/orchestrator/createAppInitialState";
import { createTerminalStateHelpers } from "@main/orchestrator/terminalState";
import { detectLocalUrlFromOutput, didReturnToShellPrompt } from "@main/orchestrator/terminalOutputDetect";
import { getLastMeaningfulAgentOutputLine, getLastMeaningfulTerminalLine } from "@main/orchestrator/terminalLineExtraction";
import type { AppState, TerminalSession } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

function createTerminal(overrides: Partial<TerminalSession> = {}): TerminalSession {
  return {
    id: "term-1",
    projectId: "proj-1",
    sessionId: "sess-1",
    worktreeId: "wt-1",
    name: "Terminal",
    status: "running",
    isBusy: false,
    workspace: "/repo/project",
    currentWorkingDirectory: "/repo/project",
    branch: "main",
    host: "local",
    shellId: "zsh",
    shellLabel: "zsh",
    command: "",
    activeCommand: null,
    pid: 123,
    lastEventAt: "2026-06-04T00:00:00.000Z",
    lastTerminalLine: "",
    launchConfig: { kind: "blank", command: "", label: "Terminal" },
    rawTerminalOutput: "",
    detectedLocalUrl: null,
    detectedLocalPort: null,
    changeSummary: null,
    ...overrides
  };
}

function createHarness(
  initialTerminal: TerminalSession,
  options: { getForegroundProcess?: () => string | null } = {}
) {
  let state: AppState = {
    ...createInitialState(),
    terminals: [initialTerminal]
  };
  let updateCount = 0;
  const buffers = new Map<string, string>();
  const activity = new Map<string, number[]>();

  const helpers = createTerminalStateHelpers({
    nowIso: () => "2026-06-04T00:00:01.000Z",
    futureIso: () => "2026-06-04T00:00:02.000Z",
    getSnapshot: () => state,
    updateState: (updater) => {
      updateCount += 1;
      state = updater(state);
    },
    getLocalTerminalState: () => null,
    setLocalTerminalState: () => undefined,
    getTerminalBuffer: (id) => buffers.get(id) ?? "",
    setTerminalBuffer: (id, value) => {
      buffers.set(id, value);
    },
    deleteTerminalActivity: (id) => {
      activity.delete(id);
    },
    getTerminalActivity: (id) => activity.get(id),
    setTerminalActivity: (id, timestamps) => {
      activity.set(id, timestamps);
    },
    setLiveTerminalSnapshot: () => undefined,
    getTerminalForegroundProcess: () => options.getForegroundProcess?.() ?? null,
    appendAgentTerminalChunk: () => undefined,
    resetAgentTranscriptFile: async () => undefined,
    emitTerminalData: () => undefined,
    notifyLocalTerminalChanged: () => undefined,
    detectLocalUrlFromOutput,
    didReturnToShellPrompt,
    getLastMeaningfulTerminalLine,
    getLastMeaningfulAgentOutputLine,
    hasBusyTerminalActivity: () => false,
    extractResumeDetails: () => null,
    buildResumeCommand: () => null,
    resolveAgentSessionTitle: async () => null
  });

  return {
    helpers,
    getTerminal: () => state.terminals[0]!,
    getUpdateCount: () => updateCount,
    getBuffer: (id: string) => buffers.get(id) ?? ""
  };
}

test("single-keystroke echo does not mark an idle terminal busy", () => {
  const harness = createHarness(createTerminal());
  harness.helpers.appendTerminalOutput("term-1", "a");
  assert.equal(harness.getTerminal().isBusy, false);
});

test("fast typing at a shell prompt neither marks the terminal busy nor broadcasts state", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 10_000 });
  const harness = createHarness(createTerminal(), { getForegroundProcess: () => "zsh" });
  harness.helpers.appendTerminalOutput("term-1", "user@host project % ");
  const afterPrompt = harness.getUpdateCount();
  assert.equal(harness.getTerminal().lastTerminalLine, "user@host project %");
  for (const key of "npm run dev".repeat(5)) {
    context.mock.timers.tick(60);
    harness.helpers.appendTerminalOutput("term-1", key);
  }
  assert.equal(harness.getTerminal().isBusy, false);
  assert.equal(harness.getUpdateCount(), afterPrompt);

  harness.helpers.appendTerminalOutput("term-1", "\r\nstarting\r\n");
  assert.ok(harness.getUpdateCount() > afterPrompt);
});

test("a running command without newlines still counts as busy", () => {
  const harness = createHarness(createTerminal(), { getForegroundProcess: () => "curl" });
  for (const chunk of ["#", "#", "#"]) harness.helpers.appendTerminalOutput("term-1", chunk);
  assert.equal(harness.getTerminal().isBusy, true);
});

test("multi-line output marks a running terminal busy and clears after idle timeout", async () => {
  const harness = createHarness(createTerminal());
  harness.helpers.appendTerminalOutput("term-1", "building project...\r\ncompiling files\r\n");
  assert.equal(harness.getTerminal().isBusy, true);
  // rawTerminalOutput is kept in the buffer map rather than copied into TerminalSession state.
  assert.equal(harness.getTerminal().rawTerminalOutput, "");
  assert.match(harness.getBuffer("term-1"), /compiling files/);

  await new Promise((resolve) => setTimeout(resolve, 1350));
  assert.equal(harness.getTerminal().isBusy, false);
});

test("rapid lastTerminalLine changes do not bypass the state update throttle while already busy", () => {
  const harness = createHarness(createTerminal({ isBusy: true }));
  harness.helpers.appendTerminalOutput("term-1", "line 1\r\n");
  const afterFirst = harness.getUpdateCount();
  harness.helpers.appendTerminalOutput("term-1", "line 2\r\n");
  harness.helpers.appendTerminalOutput("term-1", "line 3\r\n");
  assert.equal(harness.getUpdateCount(), afterFirst);

  harness.helpers.resetTerminalTranscript(harness.getTerminal());
  assert.equal(harness.getTerminal().isBusy, false);
});

test("detects running coding agent from PTY foreground process or OSC title and clears when returning to shell", async () => {
  let fgProcess: string | null = "claude";
  const harness = createHarness(createTerminal(), {
    getForegroundProcess: () => fgProcess
  });

  harness.helpers.appendTerminalOutput("term-1", "Claude Code ready\r\n");
  assert.deepEqual(harness.getTerminal().detectedAgent, { toolId: "claude", label: "Claude Code" });

  // The foreground-process lookup is throttled per terminal, so a changed process is seen on the next poll.
  await new Promise((resolve) => setTimeout(resolve, 1050));
  fgProcess = "zsh";
  harness.helpers.appendTerminalOutput("term-1", "❯ ");
  assert.equal(harness.getTerminal().detectedAgent, null);

  await new Promise((resolve) => setTimeout(resolve, 1050));
  fgProcess = "node";
  harness.helpers.appendTerminalOutput("term-1", "\u001b]0;OpenAI Codex\u0007");
  assert.deepEqual(harness.getTerminal().detectedAgent, { toolId: "codex", label: "Codex" });
});

test("clears detected local server after Ctrl+C returns to shell and does not re-detect from scrollback", async () => {
  let fgProcess: string | null = "node";
  const harness = createHarness(createTerminal(), {
    getForegroundProcess: () => fgProcess
  });

  harness.helpers.appendTerminalOutput("term-1", "Local: http://localhost:5000\r\n");
  assert.equal(harness.getTerminal().detectedLocalUrl, "http://localhost:5000");
  assert.equal(harness.getTerminal().detectedLocalPort, 5000);

  // User presses Ctrl+C; ^C echoes before node finishes shutting down.
  harness.helpers.appendTerminalOutput("term-1", "^C");
  fgProcess = "zsh";

  await new Promise((resolve) => setTimeout(resolve, 1350));
  assert.equal(harness.getTerminal().detectedLocalUrl, null);
  assert.equal(harness.getTerminal().detectedLocalPort, null);

  // Subsequent output in the same terminal must not re-detect the killed server from scrollback.
  harness.helpers.appendTerminalOutput("term-1", "README.md\r\npackage.json\r\n");
  assert.equal(harness.getTerminal().detectedLocalUrl, null);
  assert.equal(harness.getTerminal().detectedLocalPort, null);
});
