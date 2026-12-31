import type { ConnectionNotice } from "@/types/connectionNotice.types";
import type { RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import { connectionHealth } from "./connectionHealth";

/**
 * What (if anything) to tell the user about the connection to a runtime; never implies agents run while it is unreachable.
 * The words stay the same between attempts so the notice doesn't resize and push the chat around.
 */
export function connectionNotice(snapshot: RuntimeSessionSnapshot, runtimeName: string): ConnectionNotice | null {
  const { info, compatibility, connection, infoRetry } = snapshot;
  const retrying = infoRetry === "running";
  if (info.status === "error") return { tone: "danger", title: `Can't reach ${runtimeName}`, message: info.message, action: "retry", busy: retrying };
  if (compatibility && !compatibility.compatible) return { tone: "attention", title: "Version mismatch", message: compatibility.message, action: null, busy: false };
  if (info.status === "loading") return null;
  if (!snapshot.liveUpdates) {
    return { tone: "neutral", title: "Live updates unavailable", message: "This computer's Nora doesn't stream updates yet. Pull down to refresh.", action: null, busy: false };
  }
  const health = connectionHealth(snapshot);
  if (health === "reconnecting" && (connection.kind === "waiting" || connection.kind === "connecting")) {
    return { tone: "attention", title: `Reconnecting to ${runtimeName}…`, message: connection.reason, action: "reconnect", busy: connection.kind === "connecting" };
  }
  if (health === "offline" && connection.kind === "stopped") {
    return { tone: "danger", title: `Disconnected from ${runtimeName}`, message: connection.message, action: "retry", busy: retrying };
  }
  return null;
}
