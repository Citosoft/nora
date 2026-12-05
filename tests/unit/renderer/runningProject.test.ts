import {
  collectRunningProjectProcesses,
  isProjectRunCommand
} from "@/components/app/logic/runningProject";
import type { RunningProjectTerminalInput } from "@/components/app/types/runningProject.types";
import assert from "node:assert/strict";
import test from "node:test";

function createTerminal(overrides: Partial<RunningProjectTerminalInput> = {}): RunningProjectTerminalInput {
  return {
    id: "terminal-1",
    projectId: "project-1",
    name: "Terminal",
    status: "running",
    isBusy: false,
    command: "",
    activeCommand: null,
    detectedLocalUrl: null,
    detectedLocalPort: null,
    ...overrides
  };
}

test("isProjectRunCommand matches common dev/start/serve commands across ecosystems", () => {
  assert.equal(isProjectRunCommand("npm run dev"), true);
  assert.equal(isProjectRunCommand("npm start"), true);
  assert.equal(isProjectRunCommand("pnpm dev"), true);
  assert.equal(isProjectRunCommand("yarn run dev:web"), true);
  assert.equal(isProjectRunCommand("bun run start"), true);
  assert.equal(isProjectRunCommand("PORT=3000 NODE_ENV=development npm run dev"), true);
  assert.equal(isProjectRunCommand("npx vite --port 5173"), true);
  assert.equal(isProjectRunCommand("next dev"), true);
  assert.equal(isProjectRunCommand("cargo run"), true);
  assert.equal(isProjectRunCommand("go run ./cmd/server"), true);
  assert.equal(isProjectRunCommand("python3 manage.py runserver"), true);
  assert.equal(isProjectRunCommand("docker compose up"), true);
});

test("isProjectRunCommand ignores one-off build, test, and shell commands", () => {
  assert.equal(isProjectRunCommand(""), false);
  assert.equal(isProjectRunCommand("npm run build"), false);
  assert.equal(isProjectRunCommand("npm run build:app"), false);
  assert.equal(isProjectRunCommand("npm test"), false);
  assert.equal(isProjectRunCommand("npm run test:dev"), false);
  assert.equal(isProjectRunCommand("npm install"), false);
  assert.equal(isProjectRunCommand("git status"), false);
  assert.equal(isProjectRunCommand("ls -la"), false);
});

test("collectRunningProjectProcesses detects dev servers and interactive run commands", () => {
  const processes = collectRunningProjectProcesses([
    createTerminal({
      id: "term-interactive",
      name: "Shell",
      command: "",
      activeCommand: "npm run dev",
      isBusy: true
    }),
    createTerminal({
      id: "term-port",
      name: "Vite",
      command: "pnpm dev",
      detectedLocalUrl: "http://localhost:5173",
      detectedLocalPort: 5173
    }),
    createTerminal({
      id: "term-stopped",
      name: "Old dev",
      status: "stopped",
      command: "npm run dev",
      detectedLocalUrl: "http://localhost:3000",
      detectedLocalPort: 3000
    }),
    createTerminal({
      id: "term-idle",
      name: "Idle shell",
      command: "",
      activeCommand: null
    })
  ]);

  assert.equal(processes.length, 2);
  assert.deepEqual(processes[0], {
    terminalId: "term-port",
    projectId: "project-1",
    terminalName: "Vite",
    label: "pnpm dev",
    command: "pnpm dev",
    url: "http://localhost:5173",
    port: 5173,
    isInteractiveShell: false
  });
  assert.deepEqual(processes[1], {
    terminalId: "term-interactive",
    projectId: "project-1",
    terminalName: "Shell",
    label: "npm run dev",
    command: "npm run dev",
    url: null,
    port: null,
    isInteractiveShell: true
  });
});

test("collectRunningProjectProcesses detects a running local port even without a known command", () => {
  const processes = collectRunningProjectProcesses([
    createTerminal({
      id: "term-custom",
      name: "Server",
      command: "",
      activeCommand: "./scripts/custom-server.sh",
      detectedLocalUrl: "http://localhost:8080",
      detectedLocalPort: 8080
    })
  ]);

  assert.equal(processes.length, 1);
  assert.equal(processes[0]?.port, 8080);
  assert.equal(processes[0]?.label, "./scripts/custom-server.sh");
});
