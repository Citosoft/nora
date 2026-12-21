import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { sharedThreadLinkSchema } from "@shared/org-server/threads";
import { createJsonFileStore } from "@main/helpers/jsonFileStore";
import type { SharedThreadLink } from "@shared/types/org-server/threads.types";
import type { SharedThreadLinksPort, SharedThreadLinksState } from "@main/types/org-server/threads.types";

const MAX_STORED_LINKS = 500;

/** Persists links between local conversations and org-hosted shared threads in `shared-thread-links.json`. */
export function createSharedThreadLinksStore(
  directory: string,
  onReadError: (error: unknown) => void
): SharedThreadLinksPort {
  const schema = z.object({
    version: z.literal(1),
    links: z.array(sharedThreadLinkSchema).transform((links) => links.slice(-MAX_STORED_LINKS))
  });
  const store = createJsonFileStore<SharedThreadLinksState>({
    path: path.join(directory, "shared-thread-links.json"),
    nextId: randomUUID,
    empty: { version: 1, links: [] },
    normalize: (value) => schema.parse(value),
    onReadError
  });

  return {
    async list(): Promise<SharedThreadLink[]> {
      const state = await store.load();
      return [...state.links];
    },
    async save(link: SharedThreadLink): Promise<SharedThreadLink> {
      const state = await store.load();
      const next = state.links.filter((item) => item.conversationId !== link.conversationId);
      next.push(link);
      await store.save({ version: 1, links: next.slice(-MAX_STORED_LINKS) });
      return link;
    },
    async remove(conversationId: string): Promise<void> {
      const state = await store.load();
      const next = state.links.filter((item) => item.conversationId !== conversationId);
      if (next.length === state.links.length) return;
      await store.save({ version: 1, links: next });
    }
  };
}
