import type { ServerForm, ServerFormResult } from "@/types/addServer.types";
import { parseServerAddress } from "./serverAddress";

/** What most providers create a server with. */
const DEFAULT_USERNAME = "root";

export const emptyServerForm: ServerForm = { address: "", username: "", secretKind: "password", password: "", privateKey: "", passphrase: "", role: "developer" };

/** The login as entered, or what to correct first. */
export function readServerForm(form: ServerForm): ServerFormResult {
  const address = parseServerAddress(form.address);
  if (!address.ok) return { ok: false, field: "address", message: address.message };
  const { host, port } = address;
  const username = form.username.trim() || address.username || DEFAULT_USERNAME;
  const login = { host, port, username };
  if (form.secretKind === "password") {
    if (!form.password) return { ok: false, field: "secret", message: "Enter the password." };
    return { ok: true, login: { ...login, secret: { kind: "password", password: form.password } } };
  }
  const privateKey = form.privateKey.trim();
  if (!/^-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(privateKey)) return { ok: false, field: "secret", message: "Paste the whole private key, starting with “-----BEGIN”." };
  return { ok: true, login: { ...login, secret: { kind: "key", privateKey: `${privateKey}\n`, passphrase: form.passphrase || null } } };
}
