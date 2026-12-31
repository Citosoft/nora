import { REMOTE_LIMITS } from "@shared/remote-access/constants";
import type { SocketAuth, SocketAuthInput } from "@main/types/remote-access/http/runtime.types";

/** Keeps one socket tied to the sign-in that opened it: a fresh ticket from the same device is needed before each deadline. */
export function createSocketAuth({ options, tickets, identity: initial, onExpired }: SocketAuthInput): SocketAuth {
  let identity = initial;
  let deadline: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => { if (deadline) clearTimeout(deadline); deadline = null; };
  const arm = (): string => {
    stop();
    const expiresAt = Math.min(identity.expiresAt, options.now() + REMOTE_LIMITS.realtimeAuthDeadlineMs);
    deadline = setTimeout(onExpired, Math.max(1, expiresAt - options.now()));
    deadline.unref();
    return new Date(expiresAt).toISOString();
  };
  return {
    allowed: () => options.permits(identity) && identity.expiresAt > options.now(),
    arm, stop,
    renew(ticket) {
      const next = tickets.consume(ticket);
      if (!next || !options.permits(next) || next.userId !== identity.userId || next.sessionId !== identity.sessionId) return null;
      identity = next;
      return arm();
    }
  };
}
