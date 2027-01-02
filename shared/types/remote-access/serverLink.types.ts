import type { z } from "zod";
import type { serverIdentitySchema, serverLinkSchema, serverOfferSchema, serverDescriptionSchema } from "@shared/remote-access/serverLink";

/** What a server tells the desktop that is linking it. */
export type ServerOffer = z.infer<typeof serverOfferSchema>;
/** What the desktop hands back once it has registered the server to the account. */
export type ServerLink = z.infer<typeof serverLinkSchema>;
/** Who a linked server belongs to. */
export type ServerIdentity = z.infer<typeof serverIdentitySchema>;
export type ServerDescription = z.infer<typeof serverDescriptionSchema>;
