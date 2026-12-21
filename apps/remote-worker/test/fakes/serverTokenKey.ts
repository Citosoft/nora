import type { ServerTokenPrivateJwk } from "@shared/types/org-server/serverTokens.types";

/** Test-only ES256 key. Never used outside tests. */
export const TEST_SERVER_TOKEN_KEY: ServerTokenPrivateJwk = {
  kty: "EC",
  crv: "P-256",
  x: "toJaBTde8mrztZQM-7qkmRNIb8kL5D_Q8a3fwDtgSbI",
  y: "1aCJTo9RPVyUt4vBkSN_w7AjJk8s5pgHXBsOyeK0HNs",
  d: "_1PJ_mlh5Ga5BP-XYtt4GhrnoISEojaqNjlicRlSRuw",
  kid: "test-key-1"
};
