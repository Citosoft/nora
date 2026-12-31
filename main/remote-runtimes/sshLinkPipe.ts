import type { OpenLinkPipe } from "@main/types/remote-runtimes/linkServer.types";
import { openSshCommand } from "./server-setup/sshCommand";

/** Where `scripts/server/install.sh` puts it. */
const LINK_COMMAND = '"$HOME/.nora-server/bin/nora-runtime" link';
const TIMEOUT_MS = 60_000;

export const openSshLinkPipe: OpenLinkPipe = (target, signal) => {
  const command = openSshCommand(target, LINK_COMMAND, AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
  return {
    async readLine() {
      const next = await command.lines.next();
      if (!next.done) return next.value;
      await command.finished();
      throw new Error(`${target.destination} ended the connection before it was linked.`);
    },
    writeLine: (line) => command.write(`${line}\n`),
    close: command.close
  };
};
