import type { HostedTerminal, WorkbenchTerminals, WorkbenchTerminalsDeps } from "@main/types/remote-access/workbench.types";
import { WORKBENCH_LIMITS } from "@shared/remote-access/workbench";
import { RuntimeFailure } from "../http/failure";

/** Enough to redraw a screen and scroll back a good way. */
const RECENT_OUTPUT = 256 * 1024;

export function createWorkbenchTerminals({ startShell, nextId, checkout }: WorkbenchTerminalsDeps): WorkbenchTerminals {
  const terminals = new Map<string, HostedTerminal>();
  let closed = false;
  const notify = ({ watchers }: HostedTerminal): void => { for (const watcher of [...watchers]) watcher(); };

  const list = (workspaceId: string) => ({ kind: "terminals" as const, terminals: [...terminals.values()].filter((entry) => entry.workspaceId === workspaceId).map(({ details }) => details) });
  const open = (workspaceId: string, directory: string, size: { columns: number; rows: number }): HostedTerminal => {
    const used = new Set([...terminals.values()].filter((entry) => entry.workspaceId === workspaceId).map(({ details }) => details.name));
    let number = 1;
    while (used.has(`Terminal ${number}`)) number += 1;
    const id = nextId();
    const terminal: HostedTerminal = { workspaceId, details: { id, name: `Terminal ${number}`, directory, exitCode: null }, shell: null, recent: "", end: 0, watchers: new Set() };
    terminals.set(id, terminal);
    try {
      terminal.shell = startShell(directory, size, {
        onData(data) {
          terminal.end += data.length;
          terminal.recent = (terminal.recent + data).slice(-RECENT_OUTPUT);
          notify(terminal);
        },
        onExit(exitCode) {
          terminal.shell = null;
          terminal.details = { ...terminal.details, exitCode };
          notify(terminal);
        }
      });
    } catch (error) { terminals.delete(id); throw error; }
    return terminal;
  };

  return {
    async handle(request) {
      switch (request.kind) {
        case "terminals": return list(request.workspaceId);
        case "open-terminal": {
          const { target } = await checkout(request.workspaceId, request.checkoutPath);
          if (closed) throw new RuntimeFailure("unavailable", "Nora is closing on that computer.");
          if (terminals.size >= WORKBENCH_LIMITS.terminals) throw new RuntimeFailure("conflict", "That computer has as many terminals open as it allows. Close one first.");
          return { kind: "terminal", terminal: open(request.workspaceId, target.path, request).details };
        }
        case "close-terminal": {
          const terminal = terminals.get(request.terminalId);
          if (terminal?.workspaceId === request.workspaceId) { terminals.delete(request.terminalId); terminal.shell?.kill(); notify(terminal); }
          return list(request.workspaceId);
        }
      }
    },
    attach(terminalId, onChange) {
      const terminal = terminals.get(terminalId);
      if (!terminal) return null;
      terminal.watchers.add(onChange);
      return {
        read(after) {
          if (after === terminal.end) return null;
          const start = terminal.end - terminal.recent.length;
          const restart = after < start || after > terminal.end;
          return { data: restart ? terminal.recent : terminal.recent.slice(after - start), end: terminal.end, restart };
        },
        status: () => terminals.has(terminalId) ? { exitCode: terminal.details.exitCode } : null,
        write: (data) => terminal.shell?.write(data), resize: (size) => terminal.shell?.resize(size),
        detach: () => { terminal.watchers.delete(onChange); }
      };
    },
    close() {
      closed = true;
      for (const { shell } of terminals.values()) shell?.kill();
      terminals.clear();
    }
  };
}
