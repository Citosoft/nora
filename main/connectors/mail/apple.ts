import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { ConnectorToolError } from "../toolError";

const messages = z.array(z.object({ id: z.string(), subject: z.string(), sender: z.string(), date: z.string(), preview: z.string() }));
// Static JXA only. Never interpolate connector settings or message text into the script.
const script = `function run(args) {
  const inbox = Application("Mail").inbox.messages;
  const count = Math.min(Number(args[0]), inbox.length);
  const rows = [];
  for (let i = 0; i < count; i++) {
    const message = inbox[i];
    let preview = "";
    try { preview = message.content().toString().slice(0, 1000); } catch (_) {}
    rows.push({ id: String(message.id()), subject: message.subject() || "", sender: message.sender() || "",
      date: message.dateReceived().toISOString(), preview: preview });
  }
  return JSON.stringify(rows);
}`;

export async function appleMail(signal: AbortSignal, limit: number) {
  if (process.platform !== "darwin") throw new ConnectorToolError("unavailable", "Apple Mail requires macOS.");
  try {
    const { stdout } = await promisify(execFile)("/usr/bin/osascript", ["-l", "JavaScript", "-e", script, String(limit)], { signal, timeout: 30000 });
    return messages.parse(JSON.parse(stdout));
  } catch {
    throw new ConnectorToolError("tool-failed", "Check that Mail is set up and allow Nora to control Mail in System Settings → Privacy & Security → Automation.");
  }
}
