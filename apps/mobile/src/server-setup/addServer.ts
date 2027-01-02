import { errorMessage, RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import type { ServerSetupState } from "@shared/types/remote-access/serverSetup.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { AddServer, AddServerDeps, AddServerState, ManualInstall, ServerLogin } from "@/types/addServer.types";
import type { SshConnection } from "@/types/ssh.types";
import { asksForNewPassword, changeExpiredPassword } from "./expiredPassword";
import { allowLingering, allowLingeringWithPassword, manualCommand, readCheck, reasonGiven, runSetupScript } from "./setupCommands";
import { SshFailure } from "./sshFailure";

const POLL_MS = 1_500;
const DETAILS: AddServerState = { status: "details", problem: null };

/** Something the person can read as it is. */
class SetupProblem extends Error {}

/** One try, from the details being entered to the server being asked to carry on by itself. */
interface Attempt {
  login: ServerLogin;
  role: RoleSelection;
  abort: AbortController;
}

function explain(error: unknown, { host, port, secret }: ServerLogin): string {
  if (!(error instanceof SshFailure)) return errorMessage(error);
  switch (error.problem) {
    case "refused-login": return secret.kind === "password" ? "The server did not accept this username and password." : "The server did not accept this username and key.";
    case "unreadable-key": return "This key could not be read. Paste the whole private key, and its passphrase if it has one.";
    case "unreachable": return `Nothing answered at ${host} on port ${port}. Check the address and that the server is on.`;
    case "timed-out": return `${host} took too long to answer. Check the address and that the server is on.`;
    case "unsupported": return "This phone cannot connect to servers.";
    case "rejected-fingerprint":
    case "cancelled":
    case "lost": return `The connection to ${host} was lost. Try again.`;
  }
}

export function createAddServer({ ssh, directory, userId, serviceUrl, releasesUrl, wait }: AddServerDeps): AddServer {
  const places = { serviceUrl, releasesUrl };
  let state = DETAILS;
  const listeners = new Set<() => void>();
  /** Holds the password or key, so it is dropped as soon as the server no longer needs it. */
  let attempt: Attempt | null = null;
  /** The fingerprint the person accepted for an address, until the app closes. */
  const trusted = new Map<string, string>();
  let offered: string | null = null;
  /** The setup being followed; replaced or cleared, the old one is no longer shown. */
  let following: string | null = null;
  /** Counts the times everything was dropped, so work begun before one is not shown after it. */
  let changes = 0;

  const show = (next: AddServerState): void => { state = next; for (const listener of [...listeners]) listener(); };
  const addressOf = ({ host, port }: ServerLogin): string => `${host}:${port}`;

  const forgetLogin = (): void => { attempt?.abort.abort(); attempt = null; };
  const finish = (next: AddServerState): void => { changes += 1; forgetLogin(); following = null; show(next); };

  const showSetup = (setup: ServerSetupState, manual: ManualInstall | null): boolean => {
    switch (setup.status) {
      case "installing": show({ status: "installing", step: setup.step, manual: setup.step ? null : manual, offline: false }); return false;
      case "linking": show({ status: "installing", step: "linking", manual: null, offline: false }); return false;
      case "linked": finish({ status: "linked", installationId: setup.installationId, name: setup.name, already: false }); return true;
      case "failed": finish({ status: "failed", message: setup.message }); return true;
      case "cancelled": finish(DETAILS); return true;
      case "expired": finish({ status: "failed", message: manual ? "The code ran out of time. Start again for a new one." : "The server did not finish in time. Try again." }); return true;
    }
  };
  /** Reads the setup until it ends. Losing the connection meanwhile is expected: phones sleep and change networks. */
  const follow = async (setupId: string, manual: ManualInstall | null): Promise<void> => {
    following = setupId;
    for (;;) {
      await wait(POLL_MS);
      if (following !== setupId) return;
      try {
        const setup = await directory.readServerSetup(setupId);
        if (following !== setupId || showSetup(setup, manual)) return;
      } catch (error) {
        if (following !== setupId) return;
        if (error instanceof RemoteRequestError && error.code === "not-found") return finish({ status: "failed", message: "This setup is no longer known. Start again." });
        if (state.status === "installing") show({ ...state, offline: true });
      }
    }
  };

  /** Lets Nora run on after the connection closes. */
  const stayRunning = async (connection: SshConnection, username: string, password: string | null): Promise<boolean> =>
    (await connection.run(allowLingering(username))).exitCode === 0
      || (password !== null && (await connection.run(allowLingeringWithPassword(username), `${password}\n`)).exitCode === 0);

  const install = async (connection: SshConnection, current: Attempt, relink: boolean): Promise<string> => {
    const { setupId, code } = await directory.startServerSetup(current.role);
    try {
      current.abort.signal.throwIfAborted();
      const result = await connection.run(runSetupScript(places, ["--detach", ...(relink ? ["--relink"] : [])]), `${code}\n`);
      if (result.exitCode !== 0) throw new SetupProblem(reasonGiven(result) ?? "Nora could not be started on the server. Try again.");
      current.abort.signal.throwIfAborted();
      return setupId;
    } catch (error) {
      // The server may have begun, and must not join the account after this was reported as failed.
      directory.cancelServerSetup(setupId).catch(() => undefined);
      throw error;
    }
  };

  /** Carries on with a connection that is open. Resolves with the setup to follow, or null where the person has something to do first. */
  const prepare = async (connection: SshConnection, current: Attempt, accountPassword: string | null): Promise<string | null> => {
    const { secret } = current.login;
    const checked = await connection.run(runSetupScript(places, ["--check"]), "\n");
    current.abort.signal.throwIfAborted();
    if (checked.exitCode !== 0) {
      if (secret.kind === "password" && asksForNewPassword(checked)) { show({ status: "new-password", problem: null }); return null; }
      throw new SetupProblem(reasonGiven(checked) ?? "This server could not be checked. Nora needs a Linux server with a shell.");
    }
    const { server, lingerUser } = readCheck(checked.stdout);
    let relink = false;
    if (server?.ownerId) {
      if (server.ownerId !== userId) throw new SetupProblem(`${server.name} already belongs to another Nora account. Unlink it there first.`);
      const listed = (await directory.list()).some(({ installationId }) => installationId === server.installationId);
      current.abort.signal.throwIfAborted();
      if (listed) { finish({ status: "linked", installationId: server.installationId, name: server.name, already: true }); return null; }
      relink = true;
    }
    if (lingerUser) {
      const password = accountPassword ?? (secret.kind === "password" ? secret.password : null);
      const allowed = await stayRunning(connection, lingerUser, password);
      current.abort.signal.throwIfAborted();
      // After a password login there is no other password to ask for, so the script goes on to say what has to be done there.
      if (!allowed && secret.kind === "key") {
        show({ status: "account-password", username: lingerUser, problem: accountPassword === null ? null : "That password did not work." });
        return null;
      }
    }
    return install(connection, current, relink);
  };

  const withConnection = async <T>(current: Attempt, work: (connection: SshConnection) => Promise<T>): Promise<T> => {
    if (!ssh) throw new SshFailure("unsupported");
    const { login, abort } = current;
    const connection = await ssh.open({ ...login, signal: abort.signal, trustFingerprint: (fingerprint) => {
      offered = fingerprint;
      return trusted.get(addressOf(login)) === fingerprint;
    } });
    const close = (): void => connection.close();
    abort.signal.addEventListener("abort", close, { once: true });
    try { abort.signal.throwIfAborted(); return await work(connection); }
    finally { abort.signal.removeEventListener("abort", close); close(); }
  };

  const run = async (work: (connection: SshConnection, current: Attempt) => Promise<string | null>): Promise<void> => {
    const current = attempt;
    if (!current) return;
    offered = null;
    show({ status: "connecting", host: current.login.host });
    try {
      const setupId = await withConnection(current, (connection) => work(connection, current));
      if (setupId === null || current.abort.signal.aborted) return;
      forgetLogin();
      show({ status: "installing", step: null, manual: null, offline: false });
      await follow(setupId, null);
    } catch (error) {
      if (current.abort.signal.aborted) return;
      if (offered && error instanceof SshFailure && error.problem === "rejected-fingerprint") { show({ status: "fingerprint", host: current.login.host, fingerprint: offered }); return; }
      finish({ status: "details", problem: error instanceof SetupProblem ? error.message : explain(error, current.login) });
    }
  };
  const proceed = (): Promise<void> => run((connection, current) => prepare(connection, current, null));

  return {
    connects: ssh !== null,
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async connect(login, role) {
      forgetLogin();
      following = null;
      attempt = { login, role, abort: new AbortController() };
      await proceed();
    },
    async startManually(role) {
      finish({ status: "installing", step: null, manual: null, offline: false });
      const begun = changes;
      try {
        const { setupId, code } = await directory.startServerSetup(role);
        if (begun !== changes) { directory.cancelServerSetup(setupId).catch(() => undefined); return; }
        const manual = { command: manualCommand(places), code };
        show({ status: "installing", step: null, manual, offline: false });
        await follow(setupId, manual);
      } catch (error) { if (begun === changes) finish({ status: "details", problem: errorMessage(error) }); }
    },
    async trustFingerprint() {
      if (!attempt || state.status !== "fingerprint") return;
      trusted.set(addressOf(attempt.login), state.fingerprint);
      await proceed();
    },
    async setNewPassword(password) {
      if (state.status !== "new-password" || attempt?.login.secret.kind !== "password") return;
      const { password: old } = attempt.login.secret;
      await run(async (connection, current) => {
        const refusal = await changeExpiredPassword(connection, old, password);
        current.abort.signal.throwIfAborted();
        if (refusal) { show({ status: "new-password", problem: refusal }); return null; }
        current.login = { ...current.login, secret: { kind: "password", password } };
        // The server ends the connection after a change, so the rest needs a new one.
        return withConnection(current, (next) => prepare(next, current, null));
      });
    },
    async giveAccountPassword(password) {
      if (state.status === "account-password") await run((connection, current) => prepare(connection, current, password));
    },
    async cancel() {
      const setupId = following;
      if (!setupId) return finish(DETAILS);
      const manual = state.status === "installing" ? state.manual : null;
      showSetup(await directory.cancelServerSetup(setupId), manual);
    },
    reset: () => finish(DETAILS)
  };
}
