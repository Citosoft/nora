import { createClerkClient } from "@clerk/backend";
import { UpstreamError } from "../errors/upstreamError";
import type { NoraUserProfileSource } from "../types/serverTokens.types";

/** Reads the profile fields a server token carries. SDK errors become `UpstreamError` without echoing payloads. */
export function createClerkUserProfileSource(secretKey: string): NoraUserProfileSource {
  const clerk = createClerkClient({ secretKey });
  return {
    async get(userId) {
      try {
        const user = await clerk.users.getUser(userId);
        const primary = user.primaryEmailAddress;
        const name = user.fullName?.trim() ?? "";
        return {
          email: primary?.emailAddress ?? null,
          emailVerified: primary?.verification?.status === "verified",
          name: name.length > 0 ? name.slice(0, 200) : null
        };
      } catch {
        throw new UpstreamError("clerk", null, "getUser failed");
      }
    }
  };
}
