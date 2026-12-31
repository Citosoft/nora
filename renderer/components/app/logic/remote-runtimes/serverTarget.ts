import { sshServerTargetSchema } from "@shared/remote-access/remoteRuntimes";
import type { ServerTargetInput } from "@/components/app/types/remoteRuntimes.types";

/** Reads what was typed in the form; an empty port leaves it to SSH, which may have one in its config. */
export function readServerTarget(destination: string, port: string): ServerTargetInput {
  const number = port.trim() ? Number(port) : null;
  const parsed = sshServerTargetSchema.safeParse({ destination, port: number });
  if (parsed.success) return { ok: true, target: parsed.data };
  const wrongPort = parsed.error.issues.some((issue) => issue.path[0] === "port");
  return { ok: false, message: wrongPort ? "Enter a port from 1 to 65535." : "Enter a server address such as user@example.com." };
}
