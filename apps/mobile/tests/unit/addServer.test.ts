import { describe, expect, it } from "vitest";
import { createAddServer } from "@/server-setup/addServer";
import { SshFailure } from "@/server-setup/sshFailure";
import type { ServerLogin } from "@/types/addServer.types";
import type { SshClient, SshResult } from "@/types/ssh.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { ServerSetupState } from "@shared/types/remote-access/serverSetup.types";

const ME = "user_me";
const ID = "inst_0123456789abcdef";
const FINGERPRINT = "SHA256:abc";
const ROLE = { id: "developer" } as const;
const SETUP = "a".repeat(22);
const CODE = `${SETUP}.${"b".repeat(43)}`;
const withPassword: ServerLogin = { host: "203.0.113.10", port: 22, username: "ada", secret: { kind: "password", password: "old-pass" } };
const withKey: ServerLogin = { ...withPassword, secret: { kind: "key", privateKey: "KEY", passphrase: null } };
const entry: RuntimeDirectoryEntry = { installationId: ID, name: "box", environment: "server", hostname: "a.remote.withnora.run", tunnelId: "t", registeredAt: "2026-11-01T09:00:00.000Z" };

const ok = (stdout = ""): SshResult => ({ stdout, stderr: "", exitCode: 0 });
const failed = (stderr: string): SshResult => ({ stdout: "", stderr, exitCode: 1 });

interface World {
  check?: string;
  listed?: RuntimeDirectoryEntry[];
  states?: (ServerSetupState | Error)[];
  /** Answers a command, or null for the usual answer. */
  answer?: (command: string, input: string) => SshResult | null;
  cancelled?: ServerSetupState;
}

function fixture({ check = "", listed = [], states = [], answer, cancelled = { status: "cancelled" } }: World = {}) {
  const ran: { command: string; input: string }[] = [];
  const calls: string[] = [];
  const counts = { open: 0, closed: 0 };
  const ssh: SshClient = {
    async open({ trustFingerprint }) {
      if (!trustFingerprint(FINGERPRINT)) throw new SshFailure("rejected-fingerprint");
      counts.open += 1;
      return {
        async run(command, input = "") {
          ran.push({ command, input });
          return answer?.(command, input) ?? ok(command.includes("--check") ? check : "[started] nora-server-setup\n");
        },
        converse: async () => 0,
        close() { counts.closed += 1; }
      };
    }
  };
  const server = createAddServer({
    ssh, userId: ME, serviceUrl: "https://api.example.test", releasesUrl: "https://example.test/releases", wait: async () => {},
    directory: {
      list: async () => listed,
      startServerSetup: async () => { calls.push("start"); return { setupId: SETUP, code: CODE, expiresAt: "2026-11-01T09:00:00.000Z" }; },
      readServerSetup: async () => { const next = states.shift(); if (!next) return new Promise<never>(() => undefined); if (next instanceof Error) throw next; return next; },
      cancelServerSetup: async () => { calls.push("cancel"); return cancelled; }
    }
  });
  const seen: string[] = [];
  server.subscribe(() => { const state = server.getSnapshot(); seen.push(state.status === "installing" ? `installing:${state.step}${state.offline ? ":offline" : ""}` : state.status); });
  const connect = async (login: ServerLogin = withPassword): Promise<void> => { await server.connect(login, ROLE); await server.trustFingerprint(); };
  return { server, ran, calls, counts, seen, connect };
}

describe("adding a server", () => {
  it("asks about the fingerprint, installs, and follows the server to the end", async () => {
    const { server, ran, counts, seen, connect } = fixture({ states: [{ status: "installing", step: "downloading" }, new Error("offline"),
      { status: "linking" }, { status: "linked", installationId: ID, name: "box" }] });
    await server.connect(withPassword, ROLE);
    expect(server.getSnapshot()).toEqual({ status: "fingerprint", host: "203.0.113.10", fingerprint: FINGERPRINT });
    expect(ran).toEqual([]);
    await server.trustFingerprint();
    expect(seen).toEqual(["connecting", "fingerprint", "connecting", "installing:null", "installing:downloading", "installing:downloading:offline", "installing:linking", "linked"]);
    expect(server.getSnapshot()).toEqual({ status: "linked", installationId: ID, name: "box", already: false });
    expect(counts.closed).toBe(counts.open);
    const start = ran.at(-1);
    expect(start?.command).toContain("--detach");
    expect(start?.input).toBe(`${CODE}\n`);
    expect(ran.some(({ command }) => command.includes(CODE) || command.includes("old-pass"))).toBe(false);
    // The accepted fingerprint is remembered.
    void connect();
    await expect.poll(() => server.getSnapshot().status).toBe("installing");
    expect(seen.filter((status) => status === "fingerprint")).toHaveLength(1);
  });

  const checked = (ownerId: string | null): string => `Welcome!\n[server] ${JSON.stringify({ installationId: ID, name: "box", ownerId })}\n`;
  it("recognises a server that is already on this account", async () => {
    const { server, calls, connect } = fixture({ check: checked(ME), listed: [entry] });
    await connect();
    expect(server.getSnapshot()).toEqual({ status: "linked", installationId: ID, name: "box", already: true });
    expect(calls).toEqual([]);
  });
  it("links a server again after it was removed from this account", async () => {
    const { ran, connect } = fixture({ check: checked(ME), states: [{ status: "linked", installationId: ID, name: "box" }] });
    await connect();
    expect(ran.at(-1)?.command).toContain("--detach --relink");
  });
  it("leaves someone else's server alone", async () => {
    const { server, calls, connect } = fixture({ check: checked("user_other") });
    await connect();
    expect(server.getSnapshot()).toMatchObject({ status: "details", problem: expect.stringContaining("another Nora account") });
    expect(calls).toEqual([]);
  });

  it("uses the login password once for sudo, through the input", async () => {
    const { ran, connect } = fixture({ check: "[linger] ada\n", states: [{ status: "linked", installationId: ID, name: "box" }], answer: (command) => command.startsWith("loginctl") ? failed("denied") : null });
    await connect();
    expect(ran.find(({ command }) => command.startsWith("sudo -S"))?.input).toBe("old-pass\n");
  });
  it("asks for a password after a key login only when the server needs one", async () => {
    const { server, connect } = fixture({ check: "[linger] ada\n", states: [{ status: "linked", installationId: ID, name: "box" }],
      answer: (command, input) => command.startsWith("loginctl") || (command.startsWith("sudo") && input !== "right\n") ? failed("denied") : null });
    await connect(withKey);
    expect(server.getSnapshot()).toEqual({ status: "account-password", username: "ada", problem: null });
    await server.giveAccountPassword("wrong");
    expect(server.getSnapshot()).toMatchObject({ status: "account-password", problem: "That password did not work." });
    await server.giveAccountPassword("right");
    expect(server.getSnapshot().status).toBe("linked");

    const passwordless = fixture({ check: "[linger] ada\n", states: [{ status: "linked", installationId: ID, name: "box" }] });
    await passwordless.connect(withKey);
    expect(passwordless.server.getSnapshot().status).toBe("linked");
  });

  it("asks for a new password when the old one expired", async () => {
    let expired = true;
    const { server, connect } = fixture({ states: [{ status: "linked", installationId: ID, name: "box" }],
      answer: () => expired ? failed("WARNING: Your password has expired.\nPassword change required but no TTY available.\n") : null });
    await connect();
    expect(server.getSnapshot()).toEqual({ status: "new-password", problem: null });
    expired = false;
    await server.setNewPassword("new-pass");
    expect(server.getSnapshot().status).toBe("linked");
  });

  it("says why the script stopped, and takes back the code", async () => {
    const { server, calls, connect } = fixture({ answer: (command) => command.includes("--detach") ? failed("noise\nnora-server: Nora needs systemd.\n") : null });
    await connect();
    expect(server.getSnapshot()).toEqual({ status: "details", problem: "Nora needs systemd." });
    expect(calls).toEqual(["start", "cancel"]);
  });

  it("cancels on the server, and shows the server when it was too late", async () => {
    const tooLate = fixture({ cancelled: { status: "linked", installationId: ID, name: "box" } });
    await tooLate.server.connect(withPassword, ROLE);
    void tooLate.server.trustFingerprint();
    await expect.poll(() => tooLate.server.getSnapshot().status).toBe("installing");
    await tooLate.server.cancel();
    expect(tooLate.server.getSnapshot().status).toBe("linked");

    const inTime = fixture();
    void inTime.server.startManually(ROLE);
    await expect.poll(() => inTime.calls).toEqual(["start"]);
    expect(inTime.server.getSnapshot()).toMatchObject({ status: "installing", manual: { code: CODE, command: expect.stringContaining("sh nora-setup.sh --service 'https://api.example.test'") } });
    await inTime.server.cancel();
    expect(inTime.server.getSnapshot()).toEqual({ status: "details", problem: null });
  });
});
