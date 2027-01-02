import { useContext } from "react";
import { ConnectorsContext } from "@/context/connectorsContext";
import type { ConnectorsHandle } from "@/types/connectors.types";

export function useConnectors(): ConnectorsHandle {
  const handle = useContext(ConnectorsContext);
  if (!handle) throw new Error("useConnectors needs a ConnectorsProvider.");
  return handle;
}
