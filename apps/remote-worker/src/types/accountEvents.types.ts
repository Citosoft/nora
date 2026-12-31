import type { PlusBilling } from "./plan.types";

export interface AccountEventsDeps {
  /** Null until the secret is set, which refuses every event so Clerk keeps trying. */
  readonly signingSecret: string | null;
  /** Null where Nora Plus is not sold. */
  readonly billing: Pick<PlusBilling, "close"> | null;
}

export interface AccountEvents {
  /** Acts on one signed event from Clerk. Throws when it should be sent again. */
  receive(headers: Headers, body: string): Promise<"accepted" | "unverified" | "not-configured">;
}
