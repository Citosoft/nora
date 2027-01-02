import type { SetupDirectory } from "../types/serverSetup.types";
import type { ServerSetupObject } from "./setupObject";

export function durableSetups(namespace: DurableObjectNamespace<ServerSetupObject>): SetupDirectory {
  return { open: (setupId) => namespace.get(namespace.idFromName(setupId)) };
}
