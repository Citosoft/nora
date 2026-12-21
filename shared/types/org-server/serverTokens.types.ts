import type { z } from "zod";
import type {
  issueServerTokenRequestSchema,
  issueServerTokenResponseSchema,
  serverTokenClaimsSchema,
  serverTokenJwksSchema,
  serverTokenPrivateJwkSchema,
  serverTokenPublicJwkSchema
} from "@shared/org-server/serverTokens";

export type IssueServerTokenRequest = z.infer<typeof issueServerTokenRequestSchema>;
export type IssueServerTokenResponse = z.infer<typeof issueServerTokenResponseSchema>;
export type ServerTokenClaims = z.infer<typeof serverTokenClaimsSchema>;
export type ServerTokenPublicJwk = z.infer<typeof serverTokenPublicJwkSchema>;
export type ServerTokenPrivateJwk = z.infer<typeof serverTokenPrivateJwkSchema>;
export type ServerTokenJwks = z.infer<typeof serverTokenJwksSchema>;

export type ServerTokenFailureReason = "malformed" | "unknown-key" | "bad-signature" | "wrong-issuer" | "wrong-audience" | "expired";

export type ServerTokenVerification =
  | { readonly ok: true; readonly claims: ServerTokenClaims }
  | { readonly ok: false; readonly reason: ServerTokenFailureReason };

export interface ServerTokenVerifyOptions {
  readonly keys: readonly ServerTokenPublicJwk[];
  readonly issuer: string;
  /** The verifying server's own origin. */
  readonly audience: string;
  readonly now: Date;
}
