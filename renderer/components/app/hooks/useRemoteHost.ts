import { useContext } from "react";
import { RemoteHostContext } from "@/components/app/context/remoteRuntimesContext";

/** The computer the surrounding threads run on, or null for this one. */
export function useRemoteHost() {
  return useContext(RemoteHostContext);
}
