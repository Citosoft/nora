import type { ServerAddress } from "@/types/addServer.types";

const DEFAULT_PORT = 22;
const HOST = /^(?:[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?|[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*(?:%[A-Za-z0-9]+)?)$/;
const invalid = (message: string): ServerAddress => ({ ok: false, message });

/** Reads an address the way providers show it: `host`, `host:port`, `user@host` or a whole `ssh user@host` command. */
export function parseServerAddress(text: string): ServerAddress {
  const address = text.trim().replace(/^ssh(?::\/\/|\s+)/i, "").replace(/\/+$/, "");
  if (!address) return invalid("Enter the server's address.");
  const at = address.lastIndexOf("@");
  const username = at > 0 ? address.slice(0, at) : null;
  const place = address.slice(at + 1);
  // An IPv6 address has colons of its own, so a port only follows one in brackets.
  const match = /^\[([^\]]+)\](?::(\d+))?$/.exec(place) ?? /^([^:]+)(?::(\d+))?$/.exec(place);
  const host = match?.[1] ?? place;
  const port = match?.[2] ? Number(match[2]) : DEFAULT_PORT;
  if (!HOST.test(host)) return invalid("Enter an address like 203.0.113.10 or server.example.com.");
  if (port < 1 || port > 65_535) return invalid("The port must be between 1 and 65535.");
  return { ok: true, host, port, username };
}
