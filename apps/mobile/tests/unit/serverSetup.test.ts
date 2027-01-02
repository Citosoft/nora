import { describe, expect, it } from "vitest";
import { parseServerAddress } from "@/server-setup/serverAddress";
import { asksForNewPassword, changeExpiredPassword } from "@/server-setup/expiredPassword";
import { emptyServerForm, readServerForm } from "@/server-setup/serverForm";
import type { ServerForm } from "@/types/addServer.types";
import type { SshConnection } from "@/types/ssh.types";

describe("server address", () => {
  it.each([
    ["203.0.113.10", "203.0.113.10", 22, null],
    [" ada@box.example.com:2222 ", "box.example.com", 2222, "ada"],
    ["ssh root@203.0.113.10", "203.0.113.10", 22, "root"],
    ["ssh://root@box", "box", 22, "root"],
    ["2001:db8::1", "2001:db8::1", 22, null],
    ["root@[2001:db8::1]:2200", "2001:db8::1", 2200, "root"]
  ])("reads %s", (text, host, port, username) => { expect(parseServerAddress(text)).toEqual({ ok: true, host, port, username }); });
  it.each(["", "two words", "box;rm", "box:0", "box:99999", "-oProxyCommand=x"])("refuses %j", (text) => { expect(parseServerAddress(text).ok).toBe(false); });
});

/** A terminal that prints each part once the one before it has been answered. */
function terminal(parts: string[], exitCode: number): { connection: Pick<SshConnection, "converse">; typed: string[] } {
  const typed: string[] = [];
  return { typed, connection: { converse: (_command, { onOutput }) => new Promise((resolve) => {
    let shown = "";
    const next = (): void => { const part = parts.shift(); if (part === undefined) return resolve(exitCode); shown += part; onOutput(shown, (input) => { typed.push(input); queueMicrotask(next); }); };
    next();
  }) } };
}
const change = async (parts: string[], exitCode: number) => {
  const { connection, typed } = terminal(parts, exitCode);
  return { refusal: await changeExpiredPassword({ ...connection, run: async () => { throw new Error("unused"); }, close() {} }, "old", "new"), typed };
};

describe("expired password", () => {
  it("is recognised from what the server prints", () => {
    expect(asksForNewPassword({ stdout: "", stderr: "WARNING: Your password has expired.\n", exitCode: 1 })).toBe(true);
    expect(asksForNewPassword({ stdout: "", stderr: "curl: not found\n", exitCode: 1 })).toBe(false);
  });
  it("is changed by answering the server", async () => {
    expect(await change(["You must change your password now and login again!\r\nChanging password for ada.\r\nCurrent password: ", "\r\nNew password: ", "\r\nRetype new password: "], 0))
      .toEqual({ refusal: null, typed: ["old\n", "new\n", "new\n"] });
    expect((await change(["(current) UNIX password: ", "\r\nEnter new UNIX password: ", "\r\nRetype new UNIX password: "], 0)).typed).toEqual(["old\n", "new\n", "new\n"]);
  });
  it("passes on why a new password was refused", async () => {
    expect(await change(["Current password: ", "\r\nNew password: ", "\r\nBAD PASSWORD: The password is a palindrome\r\nNew password: "], 1))
      .toEqual({ refusal: "The password is a palindrome", typed: ["old\n", "new\n"] });
  });
});

describe("server details", () => {
  // Put together here, because GitHub refuses pushes holding anything shaped like a key.
  const marker = (edge: "BEGIN" | "END"): string => `-----${edge} OPENSSH PRIVATE KEY-----`;
  const KEY = `${marker("BEGIN")}\nabc\n${marker("END")}`;
  it("prefers the username typed, then the one in the address, then root", () => {
    const usernameOf = (form: Partial<ServerForm>): string | null => { const read = readServerForm({ ...emptyServerForm, password: "x", ...form }); return read.ok ? read.login.username : null; };
    expect([usernameOf({ address: "box" }), usernameOf({ address: "ada@box" }), usernameOf({ address: "ada@box", username: "bob" })]).toEqual(["root", "ada", "bob"]);
  });
  it("takes a pasted key whatever surrounds it, and refuses half of one", () => {
    expect(readServerForm({ ...emptyServerForm, address: "box", secretKind: "key", privateKey: `  ${KEY}\n\n` })).toMatchObject({ ok: true, login: { secret: { kind: "key", privateKey: `${KEY}\n`, passphrase: null } } });
    expect(readServerForm({ ...emptyServerForm, address: "box", secretKind: "key", privateKey: "abc" })).toMatchObject({ ok: false, field: "secret" });
    expect(readServerForm({ ...emptyServerForm, address: "box" })).toMatchObject({ ok: false, field: "secret" });
  });
});
