import { spawn } from "node-pty";
import { getPtyEnv, getShell, isWindows } from "@main/orchestrator/shell";
import type { StartShell } from "@main/types/remote-access/workbench.types";

/** A login shell, so it has the same PATH as signing in to the computer. */
export const startShell: StartShell = (directory, { columns, rows }, handlers) => {
  const shell = spawn(getShell(), isWindows() ? [] : ["-l"], { name: "xterm-256color", cols: columns, rows, cwd: directory, env: getPtyEnv(process.env, {}, columns, rows) });
  let running = true;
  shell.onData(handlers.onData);
  shell.onExit(({ exitCode }) => { running = false; handlers.onExit(exitCode); });
  return {
    write(data) { if (running) shell.write(data); },
    resize(size) { if (running) shell.resize(size.columns, size.rows); },
    kill() { if (running) shell.kill(); }
  };
};
