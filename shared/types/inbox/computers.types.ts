import type { z } from "zod";
import type { computerInboxesReplySchema, computerInboxesRequestSchema, computerInboxSchema } from "@shared/inbox/computers";

export type ComputerInbox = z.infer<typeof computerInboxSchema>;
export type ComputerInboxesRequest = z.infer<typeof computerInboxesRequestSchema>;
export type ComputerInboxesReply = z.infer<typeof computerInboxesReplySchema>;
