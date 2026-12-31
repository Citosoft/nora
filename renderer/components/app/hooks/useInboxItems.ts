import { useMemo } from "react";
import { placeInboxItems } from "@/components/app/logic/inbox/sections";
import type { PlacedInboxItem } from "@/components/app/types/inbox.types";
import { useInbox } from "./useInbox";
import { useRemoteRuntimes } from "./useRemoteRuntimes";

/** Everything in the inbox, here and on the account's other computers. */
export function useInboxItems(): readonly PlacedInboxItem[] {
  const { state } = useInbox();
  const { hosts } = useRemoteRuntimes();
  return useMemo(() => placeInboxItems(state.snapshot.items, hosts), [state.snapshot.items, hosts]);
}
