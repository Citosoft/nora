import type { Actor } from "../../src/types/core.types";

export interface HttpHarness {
  readonly handle: (request: Request) => Promise<Response>;
  /** A valid server token for the actor, for this server unless another audience is given. */
  token(actor: Actor, audience?: string): Promise<string>;
  /** Sends an authenticated JSON request and returns status and parsed body. */
  send(actor: Actor, method: string, path: string, body?: unknown): Promise<{ readonly status: number; readonly json: unknown }>;
}
