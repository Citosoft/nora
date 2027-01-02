import type { TunnelInspection } from "../types/cloudflare.types";
import type { SetupAlarmDeps } from "../types/serverSetup.types";

/** Whether the tunnel has been connected since the server took its link; a reused tunnel may also have been before that. */
function hasJoined({ status, disconnectedAt }: TunnelInspection, claimedAt: number): boolean {
  if (status === "healthy" || status === "degraded") return true;
  return status === "down" && disconnectedAt !== null && Date.parse(disconnectedAt) > claimedAt;
}

/**
 * Settles a server that took its link and never confirmed. One that has connected did join and only its confirmation was
 * lost; any other would use up a place on the account. Returns when to look again, or null once the setup can be forgotten.
 * Throws when Cloudflare or Clerk cannot be reached, so the alarm is tried again rather than guessing.
 */
export async function checkSetup({ core, provisioning, tunnels }: SetupAlarmDeps): Promise<number | null> {
  const check = core.check();
  if (check.kind === "forget") return null;
  if (check.kind === "wait") return check.until;
  const { ownerId, installationId, claimedAt } = check;
  const entry = (await provisioning.list(ownerId)).find((candidate) => candidate.installationId === installationId);
  const tunnel = entry ? await tunnels.inspect(entry.tunnelId) : null;
  if (tunnel && !tunnel.deleted && tunnel.status === null) throw new Error("The server's connection could not be checked");
  const joined = tunnel !== null && !tunnel.deleted && hasJoined(tunnel, claimedAt);
  if (entry && !joined) await provisioning.remove(ownerId, installationId);
  core.settle(installationId, joined ? null : "The server did not finish connecting to your account.");
  return checkSetup({ core, provisioning, tunnels });
}
