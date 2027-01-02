import type { ServerSetup, ServerSetupDeps } from "@main/types/remote-runtimes/serverSetup.types";
import type { AccountSession } from "@main/types/account/session.types";
import type { ServerDescription } from "@shared/types/remote-access/serverLink.types";
import type { ServerSetupOutcome, SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";
import { ServerNotInstalledError } from "./sshCommand";

/** How long removing a server may wait for it to answer over SSH. */
const RELEASE_TIMEOUT_MS = 15_000;

/** Adds, installs and updates servers, one at a time. */
export function createServerSetup(deps: ServerSetupDeps): ServerSetup {
  let current: { cancel: AbortController; step: string } | null = null;

  const setStep = (step: string): void => {
    if (!current || current.cancel.signal.aborted) return;
    current.step = step;
    deps.onChanged();
  };
  const remember = async (runtimeId: string, target: SshServerTarget): Promise<void> => {
    // The server is ready either way; without this, its next update only asks for the address again.
    await deps.addresses.set(runtimeId, target).catch((error: unknown) => console.error("[remote-runtimes] server address not saved", error));
  };
  const add = async (account: AccountSession, target: SshServerTarget, install: boolean, signal: AbortSignal): Promise<ServerSetupOutcome> => {
    const note = install ? (await deps.install(target, setStep, signal)).note : null;
    setStep("Connecting the server to your account");
    let server: ServerDescription;
    try { server = await deps.describe(target, signal); }
    catch (error) {
      if (!install && error instanceof ServerNotInstalledError) return { status: "not-installed" };
      throw error;
    }
    if (deps.isListed(server.installationId)) throw new Error(`${server.name} is already on your account.`);
    if (server.ownerId && server.ownerId !== account.userId) {
      throw new Error(`${server.name} is linked to another Nora account. To move it to yours, run ~/.nora-server/bin/nora-runtime unlink there first.`);
    }
    // Taken off this account before, without the server hearing of it.
    if (server.ownerId) await deps.unlink(target, signal);
    const runtimeId = await deps.link(account, target, signal);
    await remember(runtimeId, target);
    return { status: "done", runtimeId, note };
  };
  /** An address can come to mean another machine, which must not be changed in this one's place. */
  const confirm = async (runtimeId: string, target: SshServerTarget, signal: AbortSignal): Promise<void> => {
    const server = await deps.describe(target, signal);
    if (server.installationId !== runtimeId) throw new Error(`${target.destination} is a different server, ${server.name}. Check the address.`);
  };
  const update = async (runtimeId: string, target: SshServerTarget, signal: AbortSignal): Promise<ServerSetupOutcome> => {
    await confirm(runtimeId, target, signal);
    const { note } = await deps.install(target, setStep, signal);
    await remember(runtimeId, target);
    return { status: "done", runtimeId, note };
  };

  return {
    step: () => current?.step ?? null,
    async run(account, request, session) {
      if (current) throw new Error("Nora is already setting up a server. Wait for it to finish.");
      const setup = { cancel: new AbortController(), step: "Connecting to the server" };
      current = setup;
      deps.onChanged();
      const signal = AbortSignal.any([session, setup.cancel.signal]);
      try {
        return request.kind === "add" ? await add(account, request.target, request.install, signal) : await update(request.runtimeId, request.target, signal);
      } catch (error) {
        if (signal.aborted) return { status: "cancelled" };
        throw error;
      } finally {
        current = null;
        deps.onChanged();
      }
    },
    cancel() { current?.cancel.abort(); },
    async uninstall(runtimeId, signal) {
      const target = deps.addresses.get(runtimeId);
      if (!target) throw new Error("This computer does not know the server's SSH address, so it cannot uninstall Nora there.");
      await confirm(runtimeId, target, signal);
      await deps.uninstall(target, signal);
    },
    async release(runtimeId, session) {
      const target = deps.addresses.get(runtimeId);
      if (!target) return;
      const signal = AbortSignal.any([session, AbortSignal.timeout(RELEASE_TIMEOUT_MS)]);
      try { await confirm(runtimeId, target, signal); await deps.unlink(target, signal); }
      // It is off the account either way, and adding it again unlinks it first.
      catch (error) { console.error("[remote-runtimes] removed server not unlinked", error); }
    }
  };
}
