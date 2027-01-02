import { SERVER_LINK_PROTOCOL } from "@shared/remote-access/serverLink";
import type { ServerSetupService, ServerSetupServiceDeps, AbandonedServer } from "../types/serverSetup.types";
import { DirectoryFailure } from "../errors/directoryFailure";
import { quotaFailure } from "../provisioning/quota";

const ID_BYTES = 16;
const SECRET_BYTES = 32;
const CODE_REFUSED = "This setup code is no longer valid. Start again from Nora on your phone.";

const base64Url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const hashCode = async (code: string): Promise<string> =>
  base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code))));
const setupIdOf = (code: string): string => code.slice(0, code.indexOf("."));

export function createServerSetupService({ setups, provisioning, random, issuer, maxRuntimes }: ServerSetupServiceDeps): ServerSetupService {
  const removeAbandoned = async (abandoned: AbandonedServer | null): Promise<void> => {
    if (!abandoned) return;
    try { await provisioning.remove(abandoned.ownerId, abandoned.installationId); }
    catch (error) { if (!(error instanceof DirectoryFailure && error.code === "not-found")) throw error; }
  };
  const read: ServerSetupService["read"] = async (userId, setupId) => {
    const state = await setups.open(setupId).view(userId);
    if (!state) throw new DirectoryFailure("not-found", "Setup not found.");
    return state;
  };

  return {
    read,
    async start(userId, role) {
      // Found out now rather than after the whole install.
      const [{ length: count }, limit] = await Promise.all([provisioning.list(userId), maxRuntimes(userId)]);
      if (count >= limit) throw quotaFailure(limit);
      const setupId = base64Url(random.bytes(ID_BYTES));
      const code = `${setupId}.${base64Url(random.bytes(SECRET_BYTES))}`;
      const { expiresAt } = await setups.open(setupId).start({ ownerId: userId, role, codeHash: await hashCode(code) });
      return { setupId, code, expiresAt: new Date(expiresAt).toISOString() };
    },
    async cancel(userId, setupId) {
      const cancelled = await setups.open(setupId).cancel(userId);
      if (!cancelled) throw new DirectoryFailure("not-found", "Setup not found.");
      await removeAbandoned(cancelled.abandoned);
      return read(userId, setupId);
    },
    async redeem({ code, offer }) {
      const { installationId, name, port } = offer;
      const setup = setups.open(setupIdOf(code));
      const claimed = await setup.claim(await hashCode(code), { installationId, name });
      if (!claimed) throw new DirectoryFailure("forbidden", CODE_REFUSED);
      const { ownerId, role } = claimed;
      const registration = await provisioning.provision(ownerId, { installationId, name, environment: "server", port });
      // Cancelled while it was being registered, which was too late for the cancellation to remove it.
      if (!await setup.isClaimedBy(installationId)) {
        await removeAbandoned({ ownerId, installationId });
        throw new DirectoryFailure("forbidden", CODE_REFUSED);
      }
      return { protocol: SERVER_LINK_PROTOCOL, ownerId, issuer, role, registration };
    },
    async report({ code, report }) {
      const setup = setups.open(setupIdOf(code));
      const reported = await setup.report(await hashCode(code), report);
      if (!reported) throw new DirectoryFailure("forbidden", CODE_REFUSED);
      await removeAbandoned(reported.abandoned);
    }
  };
}
