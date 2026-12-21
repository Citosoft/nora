import { createHash } from "node:crypto";

export function mailKey(connectorId: string, id: string) {
  return createHash("sha256").update(JSON.stringify([connectorId, id])).digest("hex");
}

export function excerpt(text: string) {
  return text.split(/^(?:>+|On .{1,300} wrote:|--+\s*(?:Original Message|Forwarded message))/im, 1)[0]
    .replace(/\s+/g, " ").trim().slice(0, 1000);
}
