import { useSyncExternalStore } from "react";
import type { AddServer, AddServerState } from "@/types/addServer.types";
import { useRemoteAccess } from "./useRemoteAccess";

/** The server being added, which carries on while its screen is closed. */
export function useAddServer(): { state: AddServerState; server: AddServer } {
  const { addServer } = useRemoteAccess();
  return { state: useSyncExternalStore(addServer.subscribe, addServer.getSnapshot, addServer.getSnapshot), server: addServer };
}
