import { z } from "zod";
import { sharedBotSetSchema } from "@shared/bots/contracts";
import { personalizationSchema } from "@shared/personalization/contracts";
import { nativeProviderSchema } from "@shared/personalization/gateway";
import { nativeWorkspaceSchema } from "@shared/personalization/workspaces";

/**
 * Reply to `GET /v1/threads/host`: what another desktop needs to list this computer's workspaces and start threads in them.
 * It is a selection of the window's own boot state, leaving out settings that only matter on this computer. Unknown fields
 * are dropped rather than refused, so either desktop can be the newer one.
 */
export const threadHostSchema = z.object({
  cursor: z.number().int().nonnegative(),
  workspaces: z.array(nativeWorkspaceSchema),
  providers: z.array(nativeProviderSchema),
  sharedBots: z.array(sharedBotSetSchema),
  personalization: personalizationSchema.pick({ defaultRole: true, workspaceRoles: true, threadModel: true, threads: true, bots: true,
    noraChatModel: true, chatActivityClears: true }).strip()
});
