import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";
import { directoryErrorSchema } from "@shared/remote-access/directory";
import { redeemServerSetupResponseSchema, reportServerSetupResponseSchema, SERVER_SETUP_ROUTES, serverSetupCodeSchema } from "@shared/remote-access/serverSetup";
import type { RedeemServerSetupRequest, ReportServerSetupRequest } from "@shared/types/remote-access/serverSetup.types";
import type { PairOptions } from "@main/types/server/pair.types";

const ATTEMPTS = 4;
const TIMEOUT_MS = 30_000;
/** Refusals with these cannot change by asking again. */
const isFinal = (status: number): boolean => status >= 400 && status < 500 && status !== 429;

/** Only the account service itself, or something on this machine standing in for it. */
function serviceUrl(service: string): URL {
  const url = new URL(service);
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1") throw new Error("The account service needs an https address.");
  return url;
}

/** Joins the account that made the code. The caller reports a failure, which also takes the server off the account. */
export async function pair({ service, code, offer, link, fetch, wait = (ms) => sleep(ms) }: PairOptions): Promise<{ readonly name: string }> {
  const base = serviceUrl(service);
  const parsed = serverSetupCodeSchema.safeParse(code.trim());
  if (!parsed.success) throw new Error("That is not a setup code. Copy it again from Nora.");

  const post = async <T>(path: string, body: RedeemServerSetupRequest | ReportServerSetupRequest, schema: z.ZodType<T>): Promise<T> => {
    for (let attempt = 1; ; attempt += 1) {
      let problem = "The account service could not be reached from this server.";
      try {
        const response = await fetch(new URL(path, base), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS) });
        const answer: unknown = await response.json().catch(() => null);
        if (response.ok) return schema.parse(answer);
        const refusal = directoryErrorSchema.safeParse(answer);
        if (refusal.success) problem = refusal.data.error.message;
        if (isFinal(response.status)) attempt = ATTEMPTS;
      } catch (error) { console.error("[pair]", error instanceof Error ? error.message : error); }
      if (attempt >= ATTEMPTS) throw new Error(problem);
      await wait(attempt * 2_000);
    }
  };

  // The same server may redeem a code again, so a lost answer is simply asked for once more.
  const redeemed = await post(SERVER_SETUP_ROUTES.redeem, { code: parsed.data, offer: await offer() }, redeemServerSetupResponseSchema);
  await link(redeemed.link);
  // It has joined either way: the account service finds that out by itself when this never arrives.
  await post(SERVER_SETUP_ROUTES.report, { code: parsed.data, report: { kind: "linked" } }, reportServerSetupResponseSchema)
    .catch((error: unknown) => console.error("[pair] not confirmed:", error instanceof Error ? error.message : error));
  return { name: redeemed.link.registration.runtime.name };
}
