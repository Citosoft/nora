import { verifyWebhook } from "@clerk/backend/webhooks";
import { UpstreamError } from "../errors/upstreamError";
import type { AccountEvents, AccountEventsDeps } from "../types/accountEvents.types";

/** Clerk's notices about accounts. However an account is deleted, its Nora Plus must stop being charged. */
export function createAccountEvents({ signingSecret, billing }: AccountEventsDeps): AccountEvents {
  return {
    async receive(headers, body) {
      if (signingSecret === null) return "not-configured";
      const signed = new Request("https://clerk.invalid/", { method: "POST", headers, body });
      const event = await verifyWebhook(signed, { signingSecret }).catch(() => null);
      if (event === null) return "unverified";
      if (event.type !== "user.deleted" || event.data.id === undefined || billing === null) return "accepted";
      try {
        await billing.close(event.data.id);
      } catch (error) {
        console.error("Closing Nora Plus failed", error instanceof Error ? error.message : "unknown error");
        throw new UpstreamError("billing", null, "close failed");
      }
      return "accepted";
    }
  };
}
