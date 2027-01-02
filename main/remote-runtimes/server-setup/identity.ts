import type { DescribeServer, OpenSshCommand, UnlinkServer } from "@main/types/remote-runtimes/serverSetup.types";
import { serverDescriptionSchema } from "@shared/remote-access/serverLink";

const RUNTIME = '"$HOME/.nora-server/bin/nora-runtime"';
const TIMEOUT_MS = 60_000;

/** Asks the server at an address which one it is, whether or not it is linked. */
export function createServerDescriber(open: OpenSshCommand): DescribeServer {
  return async (target, signal) => {
    const command = open(target, `${RUNTIME} identity`, AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
    try {
      const next = await command.lines.next();
      if (next.done) await command.finished();
      try { return serverDescriptionSchema.parse(JSON.parse(String(next.value))); }
      catch { throw new Error(`${target.destination} did not answer as a Nora server.`); }
    } finally { command.close(); }
  };
}

/** Makes a server forget the account it was linked to, so it can be added again. */
export function createServerUnlinker(open: OpenSshCommand): UnlinkServer {
  return async (target, signal) => {
    const command = open(target, `${RUNTIME} unlink`, AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
    try { await command.finished(); }
    finally { command.close(); }
  };
}
