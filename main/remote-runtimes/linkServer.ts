import { z } from "zod";
import { SERVER_LINK_PROTOCOL, serverOfferSchema } from "@shared/remote-access/serverLink";
import type { ServerLink } from "@shared/types/remote-access/serverLink.types";
import type { ServerLinker, ServerLinkerDeps } from "@main/types/remote-runtimes/linkServer.types";

const linkedSchema = z.object({ linked: z.literal(true) });

function parseLine<T>(schema: z.ZodType<T>, line: string): T {
  try { return schema.parse(JSON.parse(line)); }
  catch { throw new Error("The server's Nora version does not match this one. Update Nora on both, then try again."); }
}

/** This computer registers the server, so the account sign-in never leaves it; the server receives only its own connection. */
export function createServerLinker({ open, control, issuer, role }: ServerLinkerDeps): ServerLinker {
  return async (session, target, signal) => {
    const accountIssuer = issuer();
    if (!accountIssuer) throw new Error("Account sign-in is unavailable.");
    const pipe = open(target, signal);
    try {
      const offer = parseLine(serverOfferSchema, await pipe.readLine());
      const registration = await control.provision(session, { installationId: offer.installationId, name: offer.name, environment: "server", port: offer.port }, signal);
      try {
        const link: ServerLink = { protocol: SERVER_LINK_PROTOCOL, ownerId: session.userId, issuer: accountIssuer, role: role(), registration };
        pipe.writeLine(JSON.stringify(link));
        parseLine(linkedSchema, await pipe.readLine());
      } catch (error) {
        // Otherwise a server that never connected would stay on the account and use up one of its places.
        await control.remove(session, offer.installationId, AbortSignal.timeout(20_000)).catch(() => undefined);
        throw error;
      }
      return offer.installationId;
    } finally { pipe.close(); }
  };
}
