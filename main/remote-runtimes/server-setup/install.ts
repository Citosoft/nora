import { shellQuote } from "@main/helpers/remoteSsh";
import type { ServerInstaller, ServerInstallerDeps } from "@main/types/remote-runtimes/serverSetup.types";

/** Long enough for a slow server to install, and for the agents on it to finish what they are doing. */
const TIMEOUT_MS = 6 * 60 * 60_000;
const STEP = /^\[([a-z]+)\] (.+)$/;

/**
 * Takes the package from its input, then runs the installer inside it. The input stays open afterwards: the installer reads
 * its end as the user cancelling, until the point where the new version takes over.
 * GNU tar only finds the installer by the exact name `scripts/buildServer.mjs` packs it under, `./` included.
 */
export function installCommand(bytes: number): string {
  const script = ["set -eu", "umask 077", 'work=$(mktemp -d "${TMPDIR:-/tmp}/nora-install.XXXXXX")', `trap 'rm -rf "$work"' EXIT`,
    `head -c ${bytes} > "$work/nora-server.tar.gz"`, 'tar -xzf "$work/nora-server.tar.gz" -C "$work" ./install.sh',
    'sh "$work/install.sh" "$work/nora-server.tar.gz" --from-desktop'].join("\n");
  // Named explicitly because the user's own shell there may not be a POSIX one.
  return `exec sh -c ${shellQuote(script)}`;
}

/** Installs or updates Nora on a server over SSH, reporting each step; answers what the user should still do there. */
export function createServerInstaller({ readPackage, open }: ServerInstallerDeps): ServerInstaller {
  return async (target, onStep, signal) => {
    const contents = await readPackage();
    onStep("Copying Nora to the server");
    const command = open(target, installCommand(contents.byteLength), AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
    let note: string | null = null;
    try {
      command.write(contents);
      for (let next = await command.lines.next(); !next.done; next = await command.lines.next()) {
        const [, id, text] = STEP.exec(next.value) ?? [];
        if (id === "note") note = text.slice(0, 500);
        else if (id) onStep(text.slice(0, 200));
      }
      await command.finished();
      return { note };
    } finally { command.close(); }
  };
}
