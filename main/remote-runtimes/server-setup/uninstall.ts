import { shellQuote } from "@main/helpers/remoteSsh";
import type { OpenSshCommand, UninstallServer } from "@main/types/remote-runtimes/serverSetup.types";

const TIMEOUT_MS = 2 * 60_000;

/**
 * Undoes `scripts/server/install.sh`, but keeps the threads, settings and workspaces beside it, which installing again picks
 * up. Sent from here rather than run from the server, because it deletes the installed version.
 */
const SCRIPT = ["set -eu", 'home="$HOME/.nora-server"',
  'XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}; export XDG_RUNTIME_DIR',
  '"$home/bin/nora-runtime" unlink', "systemctl --user disable --now nora-server",
  'rm -f "$HOME/.config/systemd/user/nora-server.service"', "systemctl --user daemon-reload",
  'rm -rf "$home/bin" "$home/current" "$home/releases" "$home/node" "$home"/node-download.*'].join("\n");

export function createServerUninstaller(open: OpenSshCommand): UninstallServer {
  return async (target, signal) => {
    const command = open(target, `exec sh -c ${shellQuote(SCRIPT)}`, AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
    try { await command.finished(); }
    finally { command.close(); }
  };
}
