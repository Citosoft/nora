import { botAvatarSchema } from "@shared/bots/contracts";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { LibraryDefinition } from "@shared/types/org-server/library.types";
import type { LibraryItemView } from "@/types/library.types";

export function publishedAvatar(definition: LibraryDefinition): BotAvatar | null {
  const parsed = botAvatarSchema.safeParse(definition["avatar"]);
  return parsed.success ? parsed.data : null;
}

export async function loadLibraryItem(client: OrgServerClient, orgId: string, itemId: string, signal: AbortSignal): Promise<LibraryItemView> {
  const { item, versions } = await client.run({ kind: "library-item", orgId, itemId }, signal);
  if (item.kind !== "bot") return { item, versions, avatar: null };
  // The page is still useful without the bot's face, so failing to read it is not a failure of the page.
  const avatar = await client.run({ kind: "library-version", orgId, itemId, version: item.latestVersion }, signal)
    .then(({ definition }) => publishedAvatar(definition), () => null);
  return { item, versions, avatar };
}
